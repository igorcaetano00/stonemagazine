/* Cadastro do boletim (Cloudflare Pages Function + KV gratuito) */
import { checarEnvio, limite, limpo, recusar } from "../../fn/seguranca.js";
export async function onRequestPost({ request, env }) {
  const motivo = checarEnvio(request);
  if (motivo) return recusar(motivo);
  if (await limite(env, request, "boletim", 10)) return recusar("limite"); // até 10 cadastros por hora por IP
  let form; try { form = await request.formData(); } catch { return recusar("formato"); }
  const voltar = (q) => Response.redirect(new URL("/obrigado" + q, request.url).toString(), 303);
  if (form.get("empresa_site")) return voltar(""); // robô de spam
  const email = limpo(form.get("email"), 190).toLowerCase();
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/.test(email)) return voltar("?erro=email");
  if (!env.NEWSLETTER) return new Response("Cadastro temporariamente indisponível. Tente novamente mais tarde.", { status: 503 });
  await env.NEWSLETTER.put("email:" + email, JSON.stringify({
    idioma: form.get("idioma") === "en" ? "en" : "pt",
    em: new Date().toISOString(),
    pais: request.cf?.country || null,
  }));
  return voltar("");
}

export const onRequest = () => new Response("Método não permitido.", { status: 405, headers: { allow: "POST" } });
