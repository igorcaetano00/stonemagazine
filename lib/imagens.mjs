/* Imagem de cada matéria.
   1) Tenta gerar com IA (Gemini, se a conta tiver acesso gratuito a modelo de imagem)
   2) Senão, busca foto em banco gratuito: Pexels (se houver PEXELS_API_KEY) e Openverse
      (Wikimedia, Flickr etc., licenças que permitem uso comercial, sem cadastro).
   A foto é otimizada (1200x675, JPEG) e salva em public/assets/fotos/, com crédito. */
import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(RAIZ, "public", "assets", "fotos");
const USADAS = join(RAIZ, "content", "imagens-usadas.json");
const env = (k) => process.env[k];

/* tema padrão por editoria, caso a IA não sugira um */
export const TEMA_EDITORIA = {
  mercado: ["granite slabs", "marble slabs", "granite quarry", "marble quarry", "quartzite slab", "stone yard slabs"],
  arquitetura: ["marble interior", "marble staircase", "stone facade building", "marble kitchen countertop", "travertine architecture", "marble bathroom"],
  construcao: ["stone facade construction", "granite cladding building", "stone flooring installation", "construction site stone", "natural stone wall"],
  exportacao: ["container ship port", "shipping containers terminal", "granite blocks quarry", "port of Vitória Espírito Santo", "container terminal cranes"],
  tecnologia: ["stone cutting machine", "granite cutting", "marble workshop", "stone saw blade cutting", "waterjet cutting", "stonemason workshop"],
  feiras: ["trade fair exhibition hall", "exhibition stand trade fair", "convention center exhibition", "trade show booth"],
};

const lerUsadas = () => { try { return new Set(JSON.parse(readFileSync(USADAS, "utf8"))); } catch { return new Set(); } };
const gravarUsadas = (s) => writeFileSync(USADAS, JSON.stringify([...s].slice(-5000), null, 2) + "\n");

async function salvar(id, buffer) {
  mkdirSync(DIR, { recursive: true });
  const out = await sharp(buffer).rotate().resize(1200, 675, { fit: "cover", position: "attention" })
    .jpeg({ quality: 78, progressive: true, mozjpeg: true }).toBuffer();
  writeFileSync(join(DIR, id + ".jpg"), out);
  const thumb = await sharp(out).resize(240, 240, { fit: "cover", position: "attention" }).jpeg({ quality: 72 }).toBuffer();
  writeFileSync(join(DIR, id + "-t.jpg"), thumb);
  return `/assets/fotos/${id}.jpg`;
}

/* ---------- 1) IA ---------- */
let iaImagemIndisponivel = (env("STONE_IMG_IA") || "").toLowerCase() === "off";
async function gerarComIA(id, cena, contexto = null) {
  if (iaImagemIndisponivel || !env("STONE_GEMINI_KEY")) return null;
  try {
    const ai = new GoogleGenAI({ apiKey: env("STONE_GEMINI_KEY"), httpOptions: { baseUrl: "https://generativelanguage.googleapis.com", apiVersion: "v1beta" } });
    let modelo = env("STONE_GEMINI_IMG_MODEL");
    if (!modelo) {
      const nomes = [];
      for await (const m of await ai.models.list({ config: { pageSize: 100 } })) nomes.push(String(m.name).replace(/^models\//, ""));
      const img = nomes.filter((n) => /image/.test(n) && /flash|gemini/.test(n) && !/imagen|edit/.test(n));
      modelo = img.filter((n) => !/preview|exp/.test(n)).sort((x, y) => y.localeCompare(x, undefined, { numeric: true }))[0]
        || img.sort((x, y) => y.localeCompare(x, undefined, { numeric: true }))[0];
      if (!modelo) { iaImagemIndisponivel = true; return null; }
      console.log("  modelo de imagem:", modelo);
    }
    const prompt = `Realistic editorial news photograph, 16:9 landscape, for a B2B natural stone industry magazine. Scene: ${cena} Natural light, true-to-life stone textures and colors, documentary style. No text, no letters, no logos, no watermarks, no flags, no identifiable faces.`;
    for (let t = 0; t < 2; t++) {
      const r = await ai.models.generateContent({ model: modelo, contents: prompt, config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9" } } });
      const parte = r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (!parte) continue;
      const buf = Buffer.from(parte.inlineData.data, "base64");
      const n = contexto ? await notas(contexto, [buf]) : null;
      console.log("  imagem gerada pelo Gemini, nota", n ? n[0] : "sem checagem");
      if (n && n[0] < 6) continue;
      const img = await salvar(id, buf);
      return { img, credito: "Imagem ilustrativa gerada por IA", licenca: null, origem: null, tipo: "ia" };
    }
    return null;
  } catch (e) {
    // sem faturamento ativo no Google AI Studio: cota de imagem é zero; segue para as outras fontes
    console.log("  imagem por IA indisponível:", String(e.message).slice(0, 160));
    iaImagemIndisponivel = true;
    return null;
  }
}

/* ---------- 2) bancos gratuitos ---------- */
const NAVEGADOR = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
async function baixar(url, referer = null) {
  // primeiro como robô identificado; se o site recusar, tenta como navegador comum (muitos sites de notícia bloqueiam robôs)
  let r = await fetch(url, { headers: { "user-agent": "StoneMagazineBot/1.0 (+https://stonemagazine.com.br)" }, signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r || !r.ok) r = await fetch(url, { headers: { "user-agent": NAVEGADOR, accept: "image/avif,image/webp,image/*,*/*;q=0.8", ...(referer ? { referer } : {}) }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("download " + r.status);
  const b = Buffer.from(await r.arrayBuffer());
  const meta = await sharp(b).metadata();
  if ((meta.width || 0) < 900 || (meta.height || 0) < 450) throw new Error("imagem pequena");
  return b;
}

async function pexels(busca) {
  const key = env("PEXELS_API_KEY");
  if (!key) return [];
  const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(busca)}&orientation=landscape&per_page=8`, { headers: { Authorization: key }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) return [];
  const j = await r.json();
  return (j.photos || []).map((p) => ({
    chave: "pexels:" + p.id, url: p.src.large2x || p.src.original,
    credito: `Foto: ${p.photographer} / Pexels`, licenca: "Licença Pexels", origem: p.url,
  }));
}

/* Pixabay: chave grátis; as fotos são baixadas e servidas pelo próprio site, como a licença pede */
async function pixabay(busca) {
  const key = env("PIXABAY_API_KEY");
  if (!key) return [];
  const q = new URLSearchParams({ key, q: busca.slice(0, 100), image_type: "photo", orientation: "horizontal", safesearch: "true", min_width: "1280", per_page: "10", lang: "en" });
  const r = await fetch(`https://pixabay.com/api/?${q}`, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) { console.log("  pixabay", r.status); return []; }
  const j = await r.json();
  return (j.hits || []).map((h) => ({
    chave: "pixabay:" + h.id, url: h.largeImageURL,
    credito: `Foto: ${h.user} / Pixabay`, licenca: "Licença Pixabay", origem: h.pageURL,
  }));
}

async function openverse(busca) {
  const q = new URLSearchParams({ q: busca, license_type: "commercial", mature: "false", aspect_ratio: "wide", size: "large", page_size: "20" });
  const r = await fetch(`https://api.openverse.org/v1/images/?${q}`, { headers: { "user-agent": "StoneMagazineBot/1.0 (+https://stonemagazine.com.br)" }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) return [];
  const j = await r.json();
  return (j.results || []).filter((x) => x.url && !/\.(svg|gif)$/i.test(x.url)).map((x) => {
    const lic = x.license === "cc0" ? "CC0" : x.license === "pdm" ? "Domínio público" : `CC ${String(x.license).toUpperCase()} ${x.license_version || ""}`.trim();
    return {
      chave: "openverse:" + x.id, url: x.url, mini: x.thumbnail,
      credito: `Foto: ${x.creator || "autor desconhecido"} / ${x.source === "wikimedia" ? "Wikimedia Commons" : x.provider || x.source}`,
      licenca: lic, origem: x.foreign_landing_url || x.url,
    };
  });
}

/* Wikimedia Commons direto (sem cadastro; todo o acervo tem licença livre para uso comercial) */
const limpar = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
async function commons(busca) {
  const q = new URLSearchParams({
    action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: "20",
    gsrsearch: `${busca} filetype:bitmap`, prop: "imageinfo", iiprop: "url|size|extmetadata|mime", iiurlwidth: "1280", origin: "*",
  });
  const r = await fetch(`https://commons.wikimedia.org/w/api.php?${q}`, { headers: { "user-agent": "StoneMagazineBot/1.0 (+https://stonemagazine.com.br)" }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) return [];
  const j = await r.json();
  return Object.values(j.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0)).map((p) => {
    const ii = p.imageinfo?.[0]; if (!ii) return null;
    const m = ii.extmetadata || {};
    const lic = limpar(m.LicenseShortName?.value);
    if (!/^image\/(jpeg|png|webp)$/.test(ii.mime || "") || (ii.width || 0) < 1000 || ii.width < ii.height || /\bNC\b|non-?commercial|fair use/i.test(lic)) return null;
    return {
      chave: "commons:" + p.pageid, url: ii.thumburl || ii.url,
      credito: `Foto: ${limpar(m.Artist?.value).slice(0, 80) || "autor desconhecido"} / Wikimedia Commons`,
      licenca: lic || "Licença livre", origem: ii.descriptionurl,
    };
  }).filter(Boolean);
}

async function doBanco(id, buscas, temas = [], semAcervo = false) {
  const usadas = lerUsadas();
  for (const busca of buscas.filter(Boolean)) {
    const opcoes = await pexels(busca).catch(() => []);
    // Openverse só com os temas fixos da editoria e só quando o acervo curado acabou (busca livre traz fotos fora de contexto)
    if (!opcoes.length && temas.includes(busca) && semAcervo) opcoes.push(...await openverse(busca).catch(() => []));
    for (const o of opcoes) {
      if (usadas.has(o.chave)) continue;
      try {
        const img = await salvar(id, await baixar(o.url));
        usadas.add(o.chave); gravarUsadas(usadas);
        return { img, credito: o.credito, licenca: o.licenca, origem: o.origem, tipo: "banco" };
      } catch { /* tenta a próxima foto */ }
    }
  }
  return null;
}

/* 3) acervo curado: fotos escolhidas uma a uma por editoria (content/fotos-curadas.json).
   Garante que nenhuma matéria fique sem foto e que a foto tenha a ver com o setor. */
async function doAcervo(id, editoria, contexto = null) {
  let acervo = {};
  try { acervo = JSON.parse(readFileSync(join(RAIZ, "content", "fotos-curadas.json"), "utf8")); } catch { return null; }
  const lista = acervo[editoria] || acervo.mercado || [];
  const usadas = lerUsadas();
  const livres = lista.filter((o) => !usadas.has(o.chave));
  if (!livres.length) {
    // acervo da editoria esgotado: antes de repetir foto, aceita a melhor do banco de fotos
    const px = await pexelsEscolhido(id, contexto?.busca || "", contexto, 1).catch(() => null);
    if (px) return px;
  }
  let ordem = [...(livres.length ? livres : lista)].sort(() => Math.random() - 0.5);
  if (contexto) {
    // a IA escolhe, entre as fotos do acervo da editoria, a que mais combina com a matéria
    const amostra = ordem.slice(0, 8), bufs = [];
    for (const o of amostra) { try { bufs.push(await baixar(o.url)); } catch { bufs.push(null); } }
    const ok = amostra.map((o, i) => ({ o, b: bufs[i] })).filter((x) => x.b);
    const n = ok.length ? await notas(contexto, ok.map((x) => x.b)) : null;
    if (n) {
      const melhor = ok.map((x, i) => ({ ...x, n: n[i] })).sort((a, b) => b.n - a.n)[0];
      console.log("  acervo, melhor nota:", melhor.n);
      const img = await salvar(id, melhor.b);
      usadas.add(melhor.o.chave); gravarUsadas(usadas);
      return { img, credito: melhor.o.credito, licenca: melhor.o.licenca, origem: melhor.o.origem, tipo: "banco" };
    }
  }
  for (const o of ordem) {
    try {
      const img = await salvar(id, await baixar(o.url));
      usadas.add(o.chave); gravarUsadas(usadas);
      return { img, credito: o.credito, licenca: o.licenca, origem: o.origem, tipo: "banco" };
    } catch { /* tenta a próxima */ }
  }
  return null;
}

/* ---------- 4) geração gratuita (Pollinations, modelo Flux) a partir da cena descrita pela IA ---------- */
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function gerarPollinations(cena, seed) {
  const prompt = `Realistic editorial news photograph for a B2B natural stone magazine. ${cena} Natural light, 35mm lens, sharp, true-to-life materials and textures. No text, no letters, no logos, no watermark, no flags.`;
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1280&height=720&nologo=true&model=flux&seed=${seed}`;
  for (let t = 0; t < 5; t++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "StoneMagazineBot/1.0 (+https://stonemagazine.com.br)" }, signal: AbortSignal.timeout(150000) });
      const tipo = r.headers.get("content-type") || "";
      if (r.ok && tipo.startsWith("image/")) return Buffer.from(await r.arrayBuffer());
      const txt = await r.text().catch(() => "");
      const seg = Number((txt.match(/Retry after (\d+)s/) || [])[1] || 50);
      console.log(`  gerador de imagem: ${r.status} ${txt.slice(0, 120)}`);
      if (r.status === 402 || r.status === 429 || r.status >= 500) await espera((seg + 5) * 1000); else return null;
    } catch (e) { console.log("  gerador de imagem falhou:", e.message); await espera(20000); }
  }
  return null;
}

/* nota da IA para as imagens; se a IA de texto estiver sem cota, devolve null (sem checagem) */
async function notas(contexto, buffers, opcoes = {}) {
  try {
    const { avaliarImagens } = await import("./ia.mjs");
    const peq = await Promise.all(buffers.map((b) => sharp(b).resize(512, 288, { fit: "cover" }).jpeg({ quality: 70 }).toBuffer()));
    return await avaliarImagens(contexto, peq, opcoes);
  } catch (e) { console.log("  checagem de imagem indisponível:", String(e.message).slice(0, 100)); return null; }
}

/* Pexels com escolha pela IA: só aceita foto com nota alta para a matéria */
const cacheBancos = new Map();
async function pexelsEscolhido(id, busca, contexto, minimo = 7) {
  if ((!env("PEXELS_API_KEY") && !env("PIXABAY_API_KEY")) || !busca) return null;
  const usadas = lerUsadas();
  if (cacheBancos.has(id)) {
    const ordem = cacheBancos.get(id);
    if (!ordem.length || ordem[0].n < minimo) return null;
    return await usarDoBanco(id, ordem[0]);
  }
  const curta = busca.split(/\s+/).slice(0, 3).join(" ");
  const buscar = async (q) => [...await pexels(q).catch(() => []), ...await pixabay(q).catch(() => [])];
  let ops = [...await buscar(busca), ...(curta !== busca ? await buscar(curta) : [])];
  ops = ops.filter((o, i, a) => !usadas.has(o.chave) && a.findIndex((x) => x.chave === o.chave) === i).slice(0, 10);
  if (!ops.length) { cacheBancos.set(id, []); return null; }
  const bufs = [];
  for (const o of ops) { try { bufs.push(await baixar(o.url)); } catch { bufs.push(null); } }
  const validos = ops.map((o, i) => ({ o, b: bufs[i] })).filter((x) => x.b);
  if (!validos.length) { cacheBancos.set(id, []); return null; }
  const n = await notas(contexto, validos.map((x) => x.b));
  const ordem = validos.map((x, i) => ({ ...x, n: n ? n[i] : 7 })).sort((a, b) => b.n - a.n);
  console.log("  bancos de fotos, notas:", ordem.map((x) => x.n).join(", "));
  cacheBancos.set(id, ordem);
  if (ordem[0].n < minimo) return null;
  return await usarDoBanco(id, ordem[0]);
}
async function usarDoBanco(id, melhor) {
  const usadas = lerUsadas();
  const img = await salvar(id, melhor.b);
  usadas.add(melhor.o.chave); gravarUsadas(usadas);
  return { img, credito: melhor.o.credito, licenca: melhor.o.licenca, origem: melhor.o.origem, tipo: "banco" };
}

/* Fotos reais de bancos gratuitos (Openverse e Wikimedia Commons) buscadas a partir da cena
   que a IA descreveu; a IA vê as candidatas e escolhe a que combina com a matéria (nota 7+). */
async function livresEscolhido(id, buscas, contexto) {
  const usadas = lerUsadas();
  let ops = [];
  for (const b of buscas.filter(Boolean)) {
    ops.push(...await openverse(b).catch(() => []), ...await commons(b).catch(() => []));
    ops = ops.filter((o, i, arr) => !usadas.has(o.chave) && arr.findIndex((x) => x.chave === o.chave) === i);
    if (ops.length >= 10) break;
  }
  ops = ops.slice(0, 10);
  if (!ops.length) return null;
  const bufs = [];
  for (const o of ops) { try { bufs.push(await baixar(o.url)); } catch { bufs.push(null); } }
  const validos = ops.map((o, i) => ({ o, b: bufs[i] })).filter((x) => x.b);
  if (!validos.length) return null;
  const n = await notas(contexto, validos.map((x) => x.b));
  if (!n) return null; // sem a checagem da IA não arrisca foto de banco livre
  const ordem = validos.map((x, i) => ({ ...x, n: n[i] })).sort((a, b) => b.n - a.n);
  console.log("  bancos livres, notas:", ordem.map((x) => x.n).join(", "));
  revisar(id, "livre", ordem.slice(0, 3).map((x) => ({ b: x.b, n: x.n })));
  if (ordem[0].n < 7) return null;
  const img = await salvar(id, ordem[0].b);
  usadas.add(ordem[0].o.chave); gravarUsadas(usadas);
  return { img, credito: ordem[0].o.credito, licenca: ordem[0].o.licenca, origem: ordem[0].o.origem, tipo: "banco" };
}

/* guarda candidatas reprovadas/aprovadas para revisão humana quando STONE_IMG_REVISAO=1 */
function revisar(id, tipo, itens) {
  if (!env("STONE_IMG_REVISAO")) return;
  const dir = join(RAIZ, "_arquivo", "revisao-imagens"); mkdirSync(dir, { recursive: true });
  itens.forEach((x, i) => sharp(x.b).resize(480, 270, { fit: "cover" }).jpeg({ quality: 70 }).toFile(join(dir, `${id.slice(0, 40)}-${tipo}-${i}-nota${x.n}.jpg`)).catch(() => {}));
}

/* Foto de divulgação: a imagem oficial que acompanha o material de fontes institucionais
   (governo, associações, organizadores de feiras, agências de release, salas de imprensa). */
const INSTITUCIONAL = /(\.gov(\.[a-z]{2})?$|\.gov\.br$|\.leg\.br$|\.jus\.br$|\.edu(\.[a-z]{2})?$|\.org(\.[a-z]{2})?$|\.int$|agenciabrasil\.ebc|prnewswire|businesswire|globenewswire|newswire\.com|coverings\.com|tisewest|stonexpo|marmomac|vitoriastonefair|cachoeirostonefair|centrorochas|abirochas|sindirochas|naturalstoneinstitute|xiamenstonefair|stonefair)/i;
export function fonteInstitucional(url = "") {
  try { const u = new URL(url); return INSTITUCIONAL.test(u.hostname) || /(press|imprensa|newsroom|noticias-da-empresa|release)/i.test(u.pathname); }
  catch { return false; }
}
const AGENCIAS = /(getty|gettyimages|reuters|apnews|ap-photo|apimages|afp|efe\.|agenciaefe|shutterstock|alamy|istock|depositphotos|dreamstime|123rf|adobestock|stock\.adobe|corbis|bloomberg|estadaoconteudo|folhapress|agenciaoglobo|[-_/]SS\d{6,}|sponsor)/i;
async function divulgacao(id, fonte, contexto) {
  if (!fonte?.imagem) return null;
  if (!fonte.forcada && (AGENCIAS.test(fonte.imagem) || AGENCIAS.test(fonte.url || ""))) { console.log("  foto da fonte é de agência paga: descartada"); return null; }
  if (!fonte.forcada && /logo|favicon|placeholder|default[-_]?(og|share|image)|og[-_]default|share[-_]default/i.test(fonte.imagem)) { console.log("  foto da fonte é logotipo/padrão: descartada"); return null; }
  let b; try { b = await baixar(fonte.imagem, fonte.url); } catch (e) { console.log("  divulgação: não baixou", e.message); return null; }
  if (fonte.forcada) { // foto escolhida pelo editor: usa sem checagem
    const img = await salvar(id, b);
    const nome = String(fonte.nome || new URL(fonte.url).hostname.replace(/^www\./, "")).slice(0, 60);
    return { img, credito: `Foto: Reprodução / ${nome}`, licenca: "", origem: fonte.url, tipo: "fonte" };
  }
  const n = await notas(contexto, [b], { fonte: true });
  const nota = n ? n[0] : 0;
  console.log("  foto da fonte, nota", nota);
  if (n && nota < 4) return null; // regra do editor: usar a foto original da matéria; só descarta logotipo, anúncio ou cartão de texto
  const img = await salvar(id, b);
  const nome = String(fonte.nome || new URL(fonte.url).hostname.replace(/^www\./, "")).slice(0, 60);
  const inst = fonteInstitucional(fonte.url);
  return { img, credito: `Foto: ${inst ? "Divulgação" : "Reprodução"} / ${nome}`, licenca: "", origem: fonte.url, tipo: inst ? "divulgacao" : "fonte" };
}

/* Ponto de entrada. Ordem:
   1) foto real do Pexels que a IA avaliou como condizente com a matéria (nota 7+);
   2) imagem gerada a partir da cena que a IA descreveu lendo a matéria (checada pela IA, nota 6+);
   3) Gemini imagem, se a conta tiver cota;
   4) acervo curado da editoria (último recurso). */
export async function obterImagem({ id, editoria, busca, descricao, titulo, fonte = null }) {
  const cena = descricao || busca || (TEMA_EDITORIA[editoria] || [])[0] || "natural stone slabs";
  const contexto = { titulo: titulo || descricao || "", cena, busca };
  const div = await divulgacao(id, fonte, contexto);
  if (div) return div;
  const px = await pexelsEscolhido(id, busca, contexto, 8);
  if (px) return px;
  const gerada = (env("STONE_IMG_IA") || "").toLowerCase() === "on" ? await gerarComIA(id, cena, contexto) : null; // pago: desligado por enquanto
  if (gerada) return gerada;
  const px7 = await pexelsEscolhido(id, busca, contexto, 7);
  if (px7) return px7;
  const livre = await livresEscolhido(id, [busca, busca && busca.split(/\s+/).slice(0, 3).join(" ")], contexto);
  if (livre) return livre;
  const px5 = await pexelsEscolhido(id, busca, contexto, 5);
  if (px5) return px5;
  if ((env("STONE_IMG_GERADOR") || "").toLowerCase() === "on") { // gratuito sai com marca d'água: desligado por padrão
    let melhor = null;
    for (const seed of [11, 47]) {
      const b = await gerarPollinations(cena, seed + (id.length % 97));
      if (!b) break;
      const n = await notas(contexto, [b]);
      const nota = n ? n[0] : 7;
      console.log(`  imagem gerada, nota ${nota}`);
      revisar(id, "gerada", [{ b, n: nota }]);
      if (!melhor || nota > melhor.nota) melhor = { b, nota };
      if (nota >= 7) break;
    }
    if (melhor && melhor.nota >= 6) {
      const img = await salvar(id, melhor.b);
      return { img, credito: "Imagem ilustrativa gerada por IA", licenca: null, origem: null, tipo: "ia" };
    }
  }
  return await doAcervo(id, editoria, contexto);
}
