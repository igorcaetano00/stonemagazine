/* Proteções comuns dos formulários (Cloudflare Pages Functions) */
const ORIGENS = ["https://stonemagazine.com.br", "https://www.stonemagazine.com.br", "https://stonemagazine.pages.dev"];
const MAX_BYTES = 20_000;

/* Recusa envios que não vêm das páginas do próprio site, corpo grande demais ou tipo errado */
export function checarEnvio(request) {
  const origem = request.headers.get("origin") || "";
  const ref = request.headers.get("referer") || "";
  const ok = ORIGENS.some((o) => origem === o || ref.startsWith(o + "/")) || /^https:\/\/[a-z0-9-]+\.stonemagazine\.pages\.dev$/.test(origem);
  if (!ok) return "origem";
  const tam = Number(request.headers.get("content-length") || 0);
  if (tam > MAX_BYTES) return "tamanho";
  const tipo = request.headers.get("content-type") || "";
  if (!/^(application\/x-www-form-urlencoded|multipart\/form-data)/i.test(tipo)) return "tipo";
  return null;
}

/* Limite de envios por IP numa janela de 1 hora (guardado no KV, expira sozinho) */
export async function limite(env, request, chave, max) {
  if (!env.NEWSLETTER) return false;
  const ip = request.headers.get("cf-connecting-ip") || "0";
  const hora = new Date().toISOString().slice(0, 13);
  const k = `rl:${chave}:${hora}:${ip}`;
  const n = Number((await env.NEWSLETTER.get(k)) || 0);
  if (n >= max) return true;
  await env.NEWSLETTER.put(k, String(n + 1), { expirationTtl: 3700 });
  return false;
}

/* Texto limpo: sem quebras de linha em campos curtos (evita injeção em cabeçalho de e-mail) e sem caracteres de controle */
export const limpo = (v, max, multilinha = false) => {
  let s = String(v || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  if (!multilinha) s = s.replace(/[\r\n]+/g, " ");
  return s.trim().slice(0, max);
};

export const recusar = (motivo) => new Response("Envio recusado.", { status: motivo === "limite" ? 429 : 400, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
