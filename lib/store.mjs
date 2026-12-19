/* Armazenamento em arquivos do repositório (content/). O GitHub guarda o histórico. */
import { readFileSync, writeFileSync, readdirSync, existsSync, unlinkSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = process.env.STONE_CONTENT_DIR || join(dirname(fileURLToPath(import.meta.url)), "..", "content");
const DIR = join(RAIZ, "materias");
const VISTOS = join(RAIZ, "vistos.json");
const LOG = join(RAIZ, "robo-log.json");
mkdirSync(DIR, { recursive: true });

const lerJSON = (f, padrao) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return padrao; } };
const gravar = (f, v) => writeFileSync(f, JSON.stringify(v, null, 2) + "\n");
const valido = (id) => typeof id === "string" && /^[a-z0-9-]{3,90}$/.test(id);

export function resumo(a) {
  return {
    id: a.id, editoria: a.editoria, data: a.data, criado_em: a.criado_em, atualizado_em: a.atualizado_em,
    origem: a.origem, tipo: a.tipo, fonte: a.fonte, img: a.img || null, img_credito: a.img_credito || null,
    title_pt: a.title_pt, title_en: a.title_en, excerpt_pt: a.excerpt_pt, excerpt_en: a.excerpt_en,
  };
}

export function todas() {
  return readdirSync(DIR).filter((f) => f.endsWith(".json"))
    .map((f) => lerJSON(join(DIR, f), null)).filter(Boolean)
    .sort((a, b) => (b.criado_em || "").localeCompare(a.criado_em || ""));
}

export async function listar() { return todas().map(resumo); }

export async function obter(id) { return valido(id) ? lerJSON(join(DIR, id + ".json"), null) : null; }

export async function slugLivre(base) {
  let slug = base, n = 2;
  while (existsSync(join(DIR, slug + ".json"))) slug = `${base}-${n++}`;
  return slug;
}

/* Defesa extra: tira qualquer marcação HTML ou endereço javascript:/data: que a IA ou a fonte tenham deixado no texto */
const higiene = (t) => String(t ?? "").replace(/<[^>]{0,500}>/g, "").replace(/\b(javascript|vbscript|data):/gi, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
export async function salvar(art) {
  if (!valido(art.id)) throw new Error("id inválido: " + art.id);
  for (const k of ["title_pt", "title_en", "excerpt_pt", "excerpt_en"]) if (art[k] != null) art[k] = higiene(art[k]);
  for (const k of ["body_pt", "body_en"]) if (Array.isArray(art[k])) art[k] = art[k].map(higiene);
  gravar(join(DIR, art.id + ".json"), art);
}

export async function remover(id) {
  const f = join(DIR, id + ".json");
  if (!valido(id) || !existsSync(f)) return false;
  unlinkSync(f);
  return true;
}

export async function limparCache() { /* a Cloudflare publica uma versão nova a cada mudança */ }

/* deduplicação: lista de hashes já processados (mantém os 6.000 mais recentes) */
let vistos = null;
const carregarVistos = () => (vistos ||= new Set(lerJSON(VISTOS, [])));
export async function jaVisto(chave) { return carregarVistos().has(chave); }
export async function marcarVisto(chave) {
  const v = carregarVistos();
  if (v.has(chave)) return false;
  v.add(chave);
  gravar(VISTOS, [...v].slice(-6000));
  return true;
}

export async function logRobo(entrada) {
  const log = lerJSON(LOG, []);
  log.unshift({ em: new Date().toISOString(), ...entrada });
  gravar(LOG, log.slice(0, 50));
}
export async function lerLogRobo() { return lerJSON(LOG, []); }
