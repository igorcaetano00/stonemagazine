/* Sentinela de segurança da Stone Magazine: roda todo dia e falha (o GitHub avisa por e-mail) se algo sair do padrão.
   Confere: site no ar, HTTPS forçado, cabeçalhos de proteção, scripts só de origens autorizadas,
   formulários respondendo, certificado válido, domínio apontando para a Cloudflare e conteúdo sem código injetado. */
import tls from "node:tls";
import { readdirSync, readFileSync, existsSync, appendFileSync } from "node:fs";
const SITE = "https://stonemagazine.com.br";
const SCRIPTS_OK = /^(\/assets\/ticker\.js(\?v=[a-f0-9]+)?|https:\/\/www\.googletagmanager\.com\/(gtm\.js|ns\.html)\?id=GTM-M9V73RMD)$/;
const res = [];
const ok = (nome, cond, det = "") => res.push({ nome, cond: !!cond, det });
const ua = { "user-agent": "StoneMagazine-Sentinela/1.0" };

async function paginas() {
  for (const caminho of ["/", "/en/", "/eventos", "/contato"]) {
    const r = await fetch(SITE + caminho, { headers: ua });
    ok(`página ${caminho} no ar`, r.status === 200, `status ${r.status}`);
    if (caminho === "/") {
      const h = (k) => r.headers.get(k) || "";
      ok("Content-Security-Policy ativa", /script-src 'self'/.test(h("content-security-policy")) && /frame-ancestors 'none'/.test(h("content-security-policy")));
      ok("HSTS ativo", /max-age=\d{7,}/.test(h("strict-transport-security")));
      ok("proteção contra iframe (clickjacking)", h("x-frame-options") === "DENY");
      ok("nosniff ativo", h("x-content-type-options") === "nosniff");
    }
    const html = await r.text();
    const fontes = [...html.matchAll(/<(?:script|iframe)[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
    const estranhas = fontes.filter((s) => !SCRIPTS_OK.test(s));
    ok(`scripts autorizados em ${caminho}`, estranhas.length === 0, estranhas.join(", "));
    ok(`sem javascript: em ${caminho}`, !/href="\s*javascript:/i.test(html));
  }
  const http = await fetch(SITE.replace("https", "http") + "/", { redirect: "manual", headers: ua });
  ok("HTTP redireciona para HTTPS", [301, 302, 307, 308].includes(http.status) && /^https:/.test(http.headers.get("location") || ""), `status ${http.status}`);
  const api = await fetch(SITE + "/api/contato", { headers: ua });
  ok("formulário de contato protegido (GET recusado)", api.status === 405, `status ${api.status}`);
  const fora = await fetch(SITE + "/api/newsletter", { method: "POST", headers: { ...ua, origin: "https://site-falso.example", "content-type": "application/x-www-form-urlencoded" }, body: "email=teste%40exemplo.com" });
  ok("envio de outro site é recusado", fora.status === 400, `status ${fora.status}`);
}

function certificado() {
  return new Promise((resolve) => {
    const s = tls.connect(443, "stonemagazine.com.br", { servername: "stonemagazine.com.br" }, () => {
      const c = s.getPeerCertificate(); s.end();
      const dias = Math.floor((new Date(c.valid_to) - Date.now()) / 864e5);
      ok("certificado HTTPS válido", s.authorized && dias > 10, `${dias} dias restantes, emissor ${c.issuer?.O || "?"}`);
      resolve();
    });
    s.on("error", (e) => { ok("certificado HTTPS válido", false, e.message); resolve(); });
  });
}

async function dns() {
  const r = await fetch("https://cloudflare-dns.com/dns-query?name=stonemagazine.com.br&type=NS", { headers: { accept: "application/dns-json" } });
  const ns = ((await r.json()).Answer || []).map((a) => a.data.toLowerCase());
  ok("domínio nos servidores da Cloudflare", ns.length > 0 && ns.every((n) => n.endsWith(".ns.cloudflare.com.")), ns.join(", "));
}

function conteudo() {
  const dir = "content/materias"; if (!existsSync(dir)) return;
  const ruins = readdirSync(dir).filter((f) => f.endsWith(".json")).filter((f) => {
    const a = JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
    const txt = [a.title_pt, a.title_en, a.excerpt_pt, a.excerpt_en, ...(a.body_pt || []), ...(a.body_en || [])].join(" ");
    return /<\s*(script|iframe|img|a|svg|object|embed)\b|javascript:|on\w+\s*=/i.test(txt);
  });
  ok("matérias sem código injetado", ruins.length === 0, ruins.join(", "));
  const js = readdirSync("public/assets").filter((f) => f.endsWith(".js"));
  ok("nenhum script novo em /assets", js.every((f) => f === "ticker.js"), js.join(", "));
}

for (const etapa of [paginas, certificado, dns, conteudo]) {
  try { await etapa(); } catch (e) { ok(`etapa ${etapa.name}`, false, e.message); }
}
const falhas = res.filter((r) => !r.cond);
const linhas = res.map((r) => `- ${r.cond ? "OK" : "FALHA"}: ${r.nome}${r.det ? ` (${r.det})` : ""}`);
console.log(linhas.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Sentinela de segurança\n${falhas.length ? `**${falhas.length} alerta(s)**` : "Tudo em ordem."}\n\n${linhas.join("\n")}\n`);
process.exit(falhas.length ? 1 : 0);
