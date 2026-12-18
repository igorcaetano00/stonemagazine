/* Fluxo completo: ler fonte → redigir → publicar. Usado pelo link manual e pelo robô. */
import { XMLParser } from "fast-xml-parser";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { FEEDS, KEYWORDS, ROBO } from "./config.mjs";
import { lerPagina, resolverBing, decodificar } from "./extrair.mjs";
import { redigir, mesmoFato } from "./ia.mjs";
import { obterImagem } from "./imagens.mjs";
import { salvar, slugLivre, listar, marcarVisto, jaVisto, logRobo } from "./store.mjs";

export const hashUrl = (u) => {
  let n = String(u || "").trim();
  try { const x = new URL(n); x.hash = ""; ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid"].forEach((p) => x.searchParams.delete(p)); n = x.toString(); } catch {}
  return createHash("sha256").update(n).digest("hex").slice(0, 32);
};

/* Pautas que não viram notícia: relatórios pagos de "tamanho de mercado", anúncios de imóveis e press releases pagos. */
const DOMINIOS_RUINS = /(factmr|futuremarketinsights|marketresearch|researchandmarkets|alliedmarketresearch|mordorintelligence|grandviewresearch|imarcgroup|expertmarketresearch|verifiedmarketresearch|businessresearchinsights|marketsandmarkets|precedenceresearch|openpr|einpresswire|issuewire|zillow|salario\.com|portalsalario|glassdoor|indeed\.|jusbrasil|realtor\.com|redfin|sothebysrealty|mansionglobal|linkedin\.com\/pulse)/i;
const TITULOS_RUINS = /(market (size|share|report|research|analysis|forecast|outlook)|size, (share|trends)|trends and forecast|\bCAGR\b|forecast 20[3-4]\d|20[3-4]\d forecast|hits (the )?market|for sale|listed (for|at) \$|\$[\d.,]+ ?(million|m)\b.*(home|estate|mansion|house|condo)|(home|estate|mansion|house|condo).*\$[\d.,]+ ?(million|m)\b|parade of homes|tamanho do mercado|imóvel à venda|sal[aá]rio|salary|\blawyers?\b|attorneys?\b|law firm|escritório de advocacia|\bvagas?\b|job openings?)/i;
export const pautaRuim = (titulo = "", link = "") => DOMINIOS_RUINS.test(link) || TITULOS_RUINS.test(titulo);

const PARADAS = new Set("the a an of in on to for and with at by from as is are its new over into about than after more".split(" "));
const termos = (t) => new Set(String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !PARADAS.has(w)));
export function repetida(tituloEn, lista) {
  const a = termos(tituloEn); if (a.size < 3) return null;
  const limite = Date.now() - 21 * 864e5;
  for (const x of lista) {
    if (new Date(x.criado_em || x.data).getTime() < limite) continue;
    const b = termos(x.title_en); if (!b.size) continue;
    const comum = [...a].filter((w) => b.has(w)).length;
    if (comum / Math.min(a.size, b.size) >= 0.75) return x;
  }
  return null;
}

/* Publica a partir de um link. modoLink=true: sem filtro de relevância. */
export async function publicarDeLink(link, { editoria = null, origem = "link", modoLink = true, notaMin = 0 } = {}) {
  let pag;
  try { pag = await lerPagina(link); }
  catch (e) {
    // site que bloqueia leitura automática: usa o texto capturado manualmente em content/manual/<hash>.json
    try { pag = JSON.parse(readFileSync(new URL(`../content/manual/${hashUrl(link)}.json`, import.meta.url), "utf8")); console.log("  usando texto capturado manualmente"); }
    catch { throw e; }
  }
  const ia = await redigir({ texto: pag.texto, titulo: pag.titulo, siteNome: pag.siteNome, url: pag.url, editoriaSugerida: editoria, modoLink });

  await marcarVisto(hashUrl(pag.url));
  await marcarVisto(hashUrl(link));

  if (!modoLink && (!ia.relevante || ia.nota < notaMin)) {
    return { publicado: false, motivo: `Fora do tema (nota ${ia.nota}): ${ia.motivo}`, titulo: pag.titulo };
  }

  // trava contra matéria repetida: mesmo fato vindo de outra fonte nos últimos 21 dias
  if (!modoLink) {
    const todasLista = await listar();
    let igual = repetida(ia.title_en, todasLista);
    if (!igual) {
      const recentes = todasLista.filter((x) => Date.now() - new Date(x.criado_em || x.data).getTime() < 21 * 864e5).slice(0, 40);
      try { igual = await mesmoFato(ia, recentes); } catch (e) { console.log("  checagem de repetição indisponível:", String(e.message).slice(0, 80)); }
    }
    if (igual) return { publicado: false, motivo: `Repetida: já publicamos "${igual.title_pt}"`, titulo: pag.titulo };
  }

  const agora = new Date();
  const id = await slugLivre(ia.slug);
  const edFinal = editoria || ia.editoria;
  let foto = null;
  try { const forcada = (process.env.STONE_IMAGEM || "").trim();
    foto = await obterImagem({ id, editoria: edFinal, busca: ia.busca_imagem_en, descricao: ia.descricao_imagem, titulo: ia.title_en, fonte: { url: pag.url, nome: pag.siteNome, imagem: forcada || pag.imagem, forcada: !!forcada } }); if (foto) foto.busca = ia.busca_imagem_en; }
  catch (e) { console.log("imagem falhou:", e.message); }
  const art = {
    id,
    editoria: edFinal,
    data: agora.toISOString().slice(0, 10),
    img: foto?.img || "",
    img_credito: foto?.credito || "",
    img_licenca: foto?.licenca || "",
    img_origem: foto?.origem || "",
    img_tipo: foto?.tipo || "",
    img_busca: ia.busca_imagem_en || "",
    img_cena: ia.descricao_imagem || "",
    criado_em: agora.toISOString(),
    atualizado_em: agora.toISOString(),
    origem,
    tipo: "curadoria",
    ia: true,
    fonte: { nome: pag.siteNome, url: pag.url, titulo: pag.titulo, publicado: pag.publicado },
    palavras_chave: ia.palavras_chave,
    title_pt: ia.title_pt, title_en: ia.title_en,
    excerpt_pt: ia.excerpt_pt, excerpt_en: ia.excerpt_en,
    body_pt: ia.body_pt, body_en: ia.body_en,
  };
  await salvar(art);
  return { publicado: true, artigo: art };
}

/* ------------------------- ROBÔ ------------------------- */
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });

async function lerFeed(f) {
  try {
    const r = await fetch(f.url, { headers: { "user-agent": "Mozilla/5.0 (compatible; StoneMagazineBot/1.0)" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return [];
    const x = parser.parse(await r.text());
    let itens = x?.rss?.channel?.item || x?.feed?.entry || [];
    if (!Array.isArray(itens)) itens = [itens];
    return itens.map((i) => {
      const link = typeof i.link === "string" ? i.link : i.link?.["@_href"] || i.guid?.["#text"] || i.guid || "";
      const txt = (v) => decodificar(typeof v === "object" ? v?.["#text"] || "" : String(v || "")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      return {
        titulo: txt(i.title),
        resumo: txt(i.description || i.summary || "").slice(0, 400),
        link: f.tipo === "bing" ? resolverBing(String(link)) : String(link),
        data: new Date(i.pubDate || i.published || i.updated || Date.now()),
        tipoFonte: f.tipo,
        setorial: !!f.setorial,
        eua: !!f.eua || /enr\.com|bdcnetwork/.test(f.url),
      };
    }).filter((i) => i.link.startsWith("http") && i.titulo);
  } catch { return []; }
}

const KW_RE = KEYWORDS.map((k) => [k, new RegExp("(^|[^a-zà-ú])" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(e?s)?([^a-zà-ú]|$)", "i")]);
function pontuar(item) {
  const t = item.titulo.toLowerCase(), d = item.resumo.toLowerCase();
  let p = 0;
  for (const [k, re] of KW_RE) { if (re.test(t)) p += 3; else if (re.test(d)) p += 1; }
  const horas = (Date.now() - item.data.getTime()) / 36e5;
  if (horas > ROBO.idade_max_horas) return 0;
  if (item.setorial) p += 3; // fonte especializada em rochas: tudo ali é do setor
  // construção e reforma nos EUA: indicadores e temas que mexem com a demanda por rocha brasileira
  if (item.eua && /countertop|kitchen|bath|remodel|tariff|housing starts|construction spending|home building|homebuilder|tile|surface|quartz|granite|marble|stone|interest rate|mortgage|multifamily|import/i.test(item.titulo + " " + item.resumo)) p += 3;
  return p + Math.max(0, 2 - horas / 24);
}

function hojeSP() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export async function rodarRobo({ manual = false } = {}) {
  const idx = await listar();
  const hoje = hojeSP();
  const feitosHoje = idx.filter((a) => a.origem === "robo" && new Date(a.criado_em).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) === hoje).length;
  if (feitosHoje >= ROBO.limite_dia) {
    await logRobo({ manual, resultado: "limite", detalhe: `Limite diário de ${ROBO.limite_dia} matérias atingido.` });
    return { publicado: false, motivo: "limite diário atingido" };
  }

  const listas = await Promise.all(FEEDS.map(lerFeed));
  const todos = listas.flat();
  const vistosAgora = new Set();
  const candidatos = [];
  for (const it of todos.sort((a, b) => pontuar(b) - pontuar(a))) {
    const p = pontuar(it);
    if (p < 3 || pautaRuim(it.titulo, it.link)) continue;
    const h = hashUrl(it.link);
    const ht = hashUrl(it.titulo.toLowerCase().replace(/\s+[-|–]\s+[^-|–]{2,60}$/, "").replace(/[^a-z0-9à-ú ]/g, "").trim());
    if (vistosAgora.has(h) || vistosAgora.has(ht)) continue;
    vistosAgora.add(h); vistosAgora.add(ht);
    if (await jaVisto(h) || await jaVisto(ht)) continue;
    candidatos.push({ ...it, hTitulo: ht });
    if (candidatos.length >= ROBO.tentativas_por_rodada) break;
  }

  const tentativas = [];
  for (const c of candidatos) {
    try {
      const r = await publicarDeLink(c.link, { origem: "robo", modoLink: false, notaMin: ROBO.nota_minima });
      await marcarVisto(c.hTitulo);
      if (r.publicado) {
        await logRobo({ manual, resultado: "publicado", detalhe: r.artigo.title_pt, id: r.artigo.id, fontes: todos.length });
        return { publicado: true, artigo: r.artigo };
      }
      tentativas.push(`${c.titulo.slice(0, 80)}: ${r.motivo}`);
    } catch (e) {
      if (!e.ia) { await marcarVisto(hashUrl(c.link)); await marcarVisto(c.hTitulo); }
      tentativas.push(`${c.titulo.slice(0, 80)}: ${e.message}`);
      if (e.ia) break; // problema na IA: não adianta tentar as outras agora; a pauta volta na próxima rodada
    }
  }

  const falhaIA = tentativas.some((t) => t.includes("Falha na IA"));
  const detalhe = falhaIA ? "IA indisponível no momento; as pautas serão tentadas na próxima rodada."
    : candidatos.length ? "Nenhuma pauta passou no filtro de tema." : "Nenhuma notícia nova do setor nas fontes.";
  await logRobo({ manual, resultado: falhaIA ? "erro" : "nada", detalhe, tentativas, fontes: todos.length });
  return { publicado: false, motivo: detalhe, tentativas };
}
