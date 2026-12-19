/* Formulário de contato: guarda cópia no KV e envia para o e-mail do editor (FormSubmit, gratuito).
   O e-mail de destino fica no segredo CONTATO_EMAIL da Cloudflare (nunca no código). */
import { checarEnvio, limite, limpo, recusar } from "../../fn/seguranca.js";
const ASSUNTOS = ["Sugestão de pauta", "Correção de matéria", "Parceria ou anúncio", "Imprensa", "Outro"];

export async function onRequestPost({ request, env }) {
  const motivo = checarEnvio(request);
  if (motivo) return recusar(motivo);
  if (await limite(env, request, "contato", 5)) return recusar("limite"); // até 5 mensagens por hora por IP
  let f; try { f = await request.formData(); } catch { return recusar("formato"); }
  const lang = f.get("idioma") === "en" ? "en" : "pt";
  const volta = (q) => Response.redirect(new URL((lang === "en" ? "/en/contato" : "/contato") + q, request.url).toString(), 303);
  if (f.get("empresa_site")) return volta("?ok=1"); // robô de spam (honeypot)

  const v = (k, max) => limpo(f.get(k), max);
  const dados = {
    nome: v("nome", 120), empresa: v("empresa", 120), email: v("email", 190).toLowerCase(),
    telefone: v("telefone", 40), assunto: ASSUNTOS.includes(v("assunto", 60)) ? v("assunto", 60) : "Outro",
    mensagem: limpo(f.get("mensagem"), 5000, true), idioma: lang,
  };
  if (!dados.nome || !/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/.test(dados.email) || dados.mensagem.length < 10 || f.get("lgpd") !== "on") {
    return volta("?erro=campos");
  }

  const em = new Date().toISOString();
  if (env.NEWSLETTER) await env.NEWSLETTER.put(`contato:${em}:${dados.email}`, JSON.stringify({ ...dados, em, pais: request.cf?.country || null }));

  const destino = env.CONTATO_EMAIL;
  if (destino) try {
    await fetch(`https://formsubmit.co/ajax/${destino}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", referer: "https://stonemagazine.com.br/contato", origin: "https://stonemagazine.com.br" },
      body: JSON.stringify({
        _subject: `[Stone Magazine] ${dados.assunto}: ${dados.nome}`,
        _template: "table", _captcha: "false", _replyto: dados.email,
        Nome: dados.nome, Empresa: dados.empresa || "-", "E-mail": dados.email, "WhatsApp/Telefone": dados.telefone || "-",
        Assunto: dados.assunto, Mensagem: dados.mensagem, Idioma: lang.toUpperCase(),
      }),
    });
  } catch { /* a cópia no KV garante que a mensagem não se perde */ }
  return volta("?ok=1");
}

export const onRequest = () => new Response("Método não permitido.", { status: 405, headers: { allow: "POST" } });
