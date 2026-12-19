/* Lote de abastecimento: N matérias por editoria, recentes e relevantes, todas com imagem.
   Uso: node scripts/lote.mjs [quantidade_por_editoria=5] [editorias=todas] */
import { XMLParser } from "fast-xml-parser";
import { publicarDeLink, hashUrl, pautaRuim } from "../lib/pipeline.mjs";
import { KEYWORDS } from "../lib/config.mjs";
import { descreverCena } from "../lib/ia.mjs";
import { todas, salvar, jaVisto, marcarVisto } from "../lib/store.mjs";
import { obterImagem } from "../lib/imagens.mjs";
import { resolverBing, decodificar } from "../lib/extrair.mjs";
import { resumoActions, SITE_PUBLICO } from "./resumo.mjs";
import { writeFileSync } from "node:fs";

/* diagnóstico: cada tentativa vai para content/lote-log.json (gravado mesmo se a execução for cancelada) */
const LOG = [];
const registrar = (ed, titulo, resultado) => {
  const linha = { em: new Date().toISOString(), ed, titulo: titulo.slice(0, 120), resultado: String(resultado).slice(0, 300) };
  LOG.push(linha); console.log(`[${ed}] ${linha.titulo} => ${linha.resultado}`);
  writeFileSync("content/lote-log.json", JSON.stringify(LOG, null, 2) + "\n");
};

const POR_ED = Math.max(1, Math.min(10, parseInt(process.argv[2] || "5", 10) || 5));
const SO = (process.argv[3] || "").split(",").map((x) => x.trim()).filter(Boolean);
const MAX_TENTATIVAS = 20;
const DIAS = 30;

const g = (q, l) => l === "pt"
  ? `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:" + DIAS + "d")}&hl=pt-BR&gl=BR&ceid=BR:pt-419`
  : `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:" + DIAS + "d")}&hl=en-US&gl=US&ceid=US:en`;
const b = (q, m) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&mkt=${m}`;

const PAUTAS = {
  mercado: [b("rochas ornamentais mercado", "pt-BR"), b("natural stone market", "en-US"), b("quartzite granite prices", "en-US"),
    g("rochas ornamentais mercado", "pt"), g("\"natural stone\" market OR demand", "en"), g("granito OR quartzito OR mármore setor", "pt")],
  arquitetura: [b("pedra natural arquitetura", "pt-BR"), b("natural stone architecture", "en-US"), b("marble interior design", "en-US"),
    g("mármore OR quartzito arquitetura projeto", "pt"), g("\"natural stone\" architecture OR facade", "en"), g("marble OR travertine interior design project", "en")],
  construcao: [b("rochas naturais construção civil", "pt-BR"), b("stone cladding facade project", "en-US"), b("natural stone construction", "en-US"),
    g("granito OR mármore OR quartzito fachada OR revestimento obra", "pt"), g("\"natural stone\" cladding OR facade OR flooring construction", "en"), g("dimension stone construction project", "en"),
    "https://www.constructiondive.com/feeds/news/", "https://www.qualifiedremodeler.com/rss",
    g("site:enr.com construction market OR tariffs OR materials", "en"), g("site:bdcnetwork.com stone OR countertop OR facade OR cladding", "en"),
    g("housing starts OR remodeling spending OR homebuilder", "en"), g("\"construção civil\" Espírito Santo OR Sinduscon", "pt"),
    g("stone facade OR limestone building OR sandstone housing architecture", "en")],
  exportacao: [b("exportação rochas ornamentais", "pt-BR"), b("exportação granito Espírito Santo", "pt-BR"), b("stone imports United States tariff", "en-US"),
    g("exportação rochas ornamentais", "pt"), g("granite OR quartzite imports Brazil", "en"), g("Centrorochas OR Abirochas exportação", "pt")],
  tecnologia: [b("máquinas beneficiamento rochas", "pt-BR"), b("stone fabrication technology", "en-US"), b("bridge saw waterjet stone", "en-US"),
    g("tecnologia beneficiamento rochas OR marmoraria", "pt"), g("stone fabrication machinery OR CNC", "en"), g("silica OR engineered stone fabricators", "en")],
  feiras: [b("feira rochas ornamentais", "pt-BR"), b("Marmomac", "en-US"), b("Coverings 2027", "en-US"),
    g("Cachoeiro Stone Fair OR Marmomac Brazil OR feira rochas", "pt"), g("TISE OR StonExpo OR Coverings 2027", "en"), g("Marmomac OR Xiamen Stone Fair", "en")],
};

const parser = new XMLParser({ ignoreAttributes: false });
async function lerFeed(url) {
  try {
    const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; StoneMagazineBot/1.0)" }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return [];
    let itens = parser.parse(await r.text())?.rss?.channel?.item || [];
    if (!Array.isArray(itens)) itens = [itens];
    const txt = (v) => decodificar(typeof v === "object" ? v?.["#text"] || "" : String(v || "")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return itens.map((i) => ({ titulo: txt(i.title), link: url.includes("bing.com") ? resolverBing(String(i.link)) : String(i.link), data: new Date(i.pubDate || Date.now()) }))
      .filter((i) => i.link.startsWith("http") && i.titulo && Date.now() - i.data.getTime() < DIAS * 864e5);
  } catch { return []; }
}
const chaveTitulo = (t) => hashUrl(t.toLowerCase().replace(/\s+[-|–]\s+[^-|–]{2,60}$/, "").replace(/[^a-z0-9à-ú ]/g, "").trim());
const TEMA = new RegExp("(^|[^a-zà-ú])(" + KEYWORDS.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(e?s)?([^a-zà-ú]|$)", "i");
/* construção: aceita também obra, reforma e mercado imobiliário dos EUA (afeta exportação); a IA decide a relevância */
const TEMA_OBRA = /(construction|construção|construcao|remodel|renovation|reforma|housing starts|homebuilder|builder|building materials|cladding|facade|fachada|revestimento|countertop|kitchen|bath|tile|flooring|obra|incorporadora|construtora|sinduscon|tariff|tarifa)/i;
let cotaEsgotada = false;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/* 1) foto para matérias antigas sem imagem */
let retro = 0;
for (const a of todas().filter((x) => !x.img)) {
  let cena = {};
  try { cena = await descreverCena({ titulo: a.title_en, resumo: a.excerpt_en, corpo: (a.body_en || []).join("\n") }); } catch {}
  const f = await obterImagem({ id: a.id, editoria: a.editoria, busca: cena.busca || null, descricao: cena.cena || a.title_en, titulo: a.title_en });
  if (f) { Object.assign(a, { img: f.img, img_credito: f.credito, img_licenca: f.licenca || "", img_origem: f.origem || "", img_tipo: f.tipo }); await salvar(a); retro++; }
}

/* 2) lote por editoria */
const relatorio = [];
for (const [ed, fontes] of Object.entries(PAUTAS)) {
  if (cotaEsgotada) break;
  // a meta é o total da editoria no site: rodadas seguintes só completam o que falta
  const ja = todas().filter((a) => a.editoria === ed).length;
  const meta = Math.max(0, POR_ED - ja);
  if (!meta) { registrar(ed, "(meta)", `já tem ${ja} matérias; nada a fazer`); continue; }
  if (SO.length && !SO.includes(ed)) continue;
  const itens = (await Promise.all(fontes.map(lerFeed))).flat().sort((x, y) => y.data - x.data);
  registrar(ed, "(busca)", `${itens.length} notícias encontradas nas fontes`);
  const vistosAqui = new Set();
  const publicadas = [], descartes = [];
  let tentativas = 0;
  for (const it of itens) {
    if (publicadas.length >= meta || tentativas >= MAX_TENTATIVAS) break;
    const ht = chaveTitulo(it.titulo);
    if (vistosAqui.has(ht) || await jaVisto(ht) || await jaVisto(hashUrl(it.link))) continue;
    vistosAqui.add(ht);
    if (!TEMA.test(it.titulo) && !(ed === "construcao" && TEMA_OBRA.test(it.titulo))) continue; // título sem relação com o setor: nem gasta IA
    if (pautaRuim(it.titulo, it.link)) { registrar(ed, it.titulo, "Ignorada: relatório pago, anúncio de imóvel ou release"); continue; }
    tentativas++;
    try {
      const r = await publicarDeLink(it.link, { editoria: ed, origem: "lote", modoLink: false, notaMin: 6 });
      await marcarVisto(ht);
      registrar(ed, it.titulo, r.publicado ? "PUBLICADA " + (r.artigo.img ? "com foto" : "SEM FOTO") : r.motivo);
      if (r.publicado) {
        if (!r.artigo.img) descartes.push(`${it.titulo.slice(0, 70)}: publicada, mas sem foto disponível`);
        publicadas.push(r.artigo);
      } else descartes.push(`${it.titulo.slice(0, 70)}: ${r.motivo.slice(0, 90)}`);
    } catch (e) {
      registrar(ed, it.titulo, "ERRO " + e.message);
      if (!e.ia) await marcarVisto(ht);
      descartes.push(`${it.titulo.slice(0, 70)}: ${String(e.message).slice(0, 90)}`);
      if (e.esgotado) { cotaEsgotada = true; break; }
      if (e.ia) await espera(30000);
    }
    await espera(4000); // respeita o limite de requisições do nível gratuito
  }
  relatorio.push({ ed, publicadas, descartes, candidatos: itens.length });
  console.log(`${ed}: ${publicadas.length}/${POR_ED} publicadas (${tentativas} tentativas)`);
}

let md = `### Lote de matérias\n\nFotos adicionadas em matérias antigas: ${retro}\n${cotaEsgotada ? "\n> A cota diária gratuita da IA acabou. O restante sai na próxima rodada.\n" : ""}`;
for (const r of relatorio) {
  md += `\n**${r.ed}**: ${r.publicadas.length} novas nesta rodada (meta ${POR_ED} por editoria) (${r.candidatos} notícias encontradas)\n`;
  md += r.publicadas.map((a) => `- [${a.title_pt}](${SITE_PUBLICO}/materia/${a.id})${a.img ? "" : " (sem foto)"}`).join("\n") + "\n";
  if (r.descartes.length) md += `<details><summary>${r.descartes.length} descartadas</summary>\n\n${r.descartes.map((d) => "- " + d).join("\n")}\n</details>\n`;
}
resumoActions(md);
