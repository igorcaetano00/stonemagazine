// Roda só em /api/* (ver public/_routes.json). Redireciona www e aplica cabeçalhos de segurança às respostas das funções.
const SEG = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "strict-transport-security": "max-age=31536000; includeSubDomains; preload",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "cache-control": "no-store",
};
export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname === "www.stonemagazine.com.br") {
    url.hostname = "stonemagazine.com.br";
    return Response.redirect(url.toString(), 301);
  }
  let r;
  try { r = await next(); } catch { r = new Response("Erro temporário.", { status: 500 }); } // nunca expõe detalhes internos
  const resp = new Response(r.body, r);
  for (const [k, v] of Object.entries(SEG)) resp.headers.set(k, v);
  return resp;
}
