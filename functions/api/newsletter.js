/* Cadastro do boletim (Cloudflare Pages Function + KV gratuito) */
export async function onRequestPost({ request, env }) {
  const form = await request.formData();
  const voltar = (q) => Response.redirect(new URL("/obrigado" + q, request.url).toString(), 303);
  if (form.get("empresa_site")) return voltar(""); // robô de spam
  const email = String(form.get("email") || "").trim().toLowerCase();
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/.test(email)) return voltar("?erro=email");
  if (!env.NEWSLETTER) return new Response("Cadastro temporariamente indisponível. Tente novamente mais tarde.", { status: 503 });
  await env.NEWSLETTER.put("email:" + email, JSON.stringify({
    idioma: form.get("idioma") === "en" ? "en" : "pt",
    em: new Date().toISOString(),
    pais: request.cf?.country || null,
  }));
  return voltar("");
}
