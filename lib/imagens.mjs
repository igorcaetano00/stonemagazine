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
async function gerarComIA(id, descricao) {
  if (iaImagemIndisponivel || !env("STONE_GEMINI_KEY")) return null;
  try {
    const ai = new GoogleGenAI({ apiKey: env("STONE_GEMINI_KEY"), httpOptions: { baseUrl: "https://generativelanguage.googleapis.com", apiVersion: "v1beta" } });
    let modelo = env("STONE_GEMINI_IMG_MODEL");
    if (!modelo) {
      const nomes = [];
      for await (const m of await ai.models.list({ config: { pageSize: 100 } })) nomes.push(String(m.name).replace(/^models\//, ""));
      modelo = nomes.filter((n) => /flash.*image|image.*flash/.test(n) && !/preview|exp/.test(n)).sort().pop()
        || nomes.filter((n) => /flash.*image/.test(n)).sort().pop();
      if (!modelo) { iaImagemIndisponivel = true; return null; }
    }
    const r = await ai.models.generateContent({
      model: modelo,
      contents: `Fotografia editorial realista, horizontal 16:9, para matéria de revista B2B do setor de rochas naturais: ${descricao}. Sem texto, sem logotipos, sem marcas d'água, sem pessoas identificáveis.`,
      config: { responseModalities: ["IMAGE"] },
    });
    const parte = r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    if (!parte) return null;
    const img = await salvar(id, Buffer.from(parte.inlineData.data, "base64"));
    return { img, credito: "Imagem ilustrativa gerada por IA", licenca: null, origem: null, tipo: "ia" };
  } catch (e) {
    // sem cota gratuita de imagem ou modelo indisponível: usa o banco de imagens no restante da execução
    console.log("imagem por IA indisponível:", String(e.message).slice(0, 160));
    iaImagemIndisponivel = true;
    return null;
  }
}

/* ---------- 2) bancos gratuitos ---------- */
async function baixar(url) {
  const r = await fetch(url, { headers: { "user-agent": "StoneMagazineBot/1.0 (+https://stonemagazine.com.br)" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("download " + r.status);
  const b = Buffer.from(await r.arrayBuffer());
  const meta = await sharp(b).metadata();
  if ((meta.width || 0) < 900 || (meta.height || 0) < 450) throw new Error("imagem pequena");
  return b;
}

async function pexels(busca) {
  const key = env("PEXELS_API_KEY");
  if (!key) return [];
  const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(busca)}&orientation=landscape&per_page=15`, { headers: { Authorization: key }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) return [];
  const j = await r.json();
  return (j.photos || []).map((p) => ({
    chave: "pexels:" + p.id, url: p.src.large2x || p.src.original,
    credito: `Foto: ${p.photographer} / Pexels`, licenca: "Licença Pexels", origem: p.url,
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
      chave: "openverse:" + x.id, url: x.url,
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
    gsrsearch: `${busca} filetype:bitmap`, prop: "imageinfo", iiprop: "url|size|extmetadata|mime", iiurlwidth: "1600", origin: "*",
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
async function doAcervo(id, editoria) {
  let acervo = {};
  try { acervo = JSON.parse(readFileSync(join(RAIZ, "content", "fotos-curadas.json"), "utf8")); } catch { return null; }
  const lista = acervo[editoria] || acervo.mercado || [];
  const usadas = lerUsadas();
  const livres = lista.filter((o) => !usadas.has(o.chave));
  const ordem = [...(livres.length ? livres : lista)].sort(() => Math.random() - 0.5);
  for (const o of ordem) {
    try {
      const img = await salvar(id, await baixar(o.url));
      usadas.add(o.chave); gravarUsadas(usadas);
      return { img, credito: o.credito, licenca: o.licenca, origem: o.origem, tipo: "banco" };
    } catch { /* tenta a próxima */ }
  }
  return null;
}

/* Ponto de entrada: sempre tenta devolver uma imagem */
export async function obterImagem({ id, editoria, busca, descricao }) {
  const ia = await gerarComIA(id, descricao || busca || editoria);
  if (ia) return ia;
  const temas = TEMA_EDITORIA[editoria] || TEMA_EDITORIA.mercado;
  const curta = busca ? busca.split(/\s+/).slice(0, 3).join(" ") : null;
  const sorteio = [...temas].sort(() => Math.random() - 0.5);
  return (await doBanco(id, [busca, curta, ...sorteio], temas)) || (await doAcervo(id, editoria)) || (await doBanco(id, sorteio, temas, true));
}
