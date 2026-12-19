/* Gera o site estático em dist/ a partir de content/materias.
   Roda na Cloudflare Pages a cada atualização do repositório. */
import { mkdirSync, writeFileSync, cpSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { todas, resumo } from "../lib/store.mjs";
import { EDITORIAS, SITE, siteUrl, EVENTS } from "../lib/config.mjs";
import { paginaHome, paginaMateria, paginaEditoria, pagina404, paginaSobre, paginaContato, paginaEventos, icsEvento, esc, urlMateria, urlEditoria, urlHome } from "../lib/render.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(RAIZ, "dist");
const u = siteUrl();

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(RAIZ, "public"), OUT, { recursive: true });

const escrever = (rel, conteudo) => {
  const f = join(OUT, rel);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, conteudo);
};

/* câmbio no momento do build (o navegador atualiza ao vivo) */
let fx = [];
try {
  const r = await fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,CNY-BRL", { signal: AbortSignal.timeout(4000) });
  const j = await r.json();
  fx = [["USDBRL", "USD/BRL"], ["EURBRL", "EUR/BRL"], ["CNYBRL", "CNY/BRL"]].filter(([k]) => j[k])
    .map(([k, label]) => ({ label, valor: +j[k].bid, var: +j[k].pctChange || 0 }));
} catch { console.log("câmbio indisponível no build; o navegador carrega ao vivo"); }

const completas = todas();
const lista = completas.map(resumo);

for (const lang of ["pt", "en"]) {
  const pre = lang === "en" ? "en/" : "";
  escrever(`${pre}index.html`, paginaHome(lang, lista, fx));
  for (const a of completas) {
    const rel = lista.filter((x) => x.id !== a.id && x.editoria === a.editoria).slice(0, 3);
    const fill = rel.length >= 3 ? rel : [...rel, ...lista.filter((x) => x.id !== a.id && !rel.includes(x))].slice(0, 3);
    escrever(`${pre}materia/${a.id}.html`, paginaMateria(lang, a, fill, fx));
  }
  for (const ed of EDITORIAS) {
    escrever(`${pre}editoria/${ed.id}.html`, paginaEditoria(lang, ed, lista.filter((a) => a.editoria === ed.id).slice(0, 60), fx));
  }
}
escrever("404.html", pagina404("pt"));
escrever("sobre.html", paginaSobre("pt", completas.length));
escrever("en/sobre.html", paginaSobre("en", completas.length));
escrever("eventos.html", paginaEventos("pt"));
escrever("en/eventos.html", paginaEventos("en"));
for (const e of EVENTS) escrever(`eventos/${e.id}.ics`, icsEvento(e));
escrever("contato.html", paginaContato("pt"));
escrever("en/contato.html", paginaContato("en"));

/* robots.txt */
/* robots.txt: buscadores e robôs de IA são bem-vindos (descoberta orgânica) */
const robosIA = ["Googlebot", "Googlebot-News", "Google-Extended", "Bingbot", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Applebot", "Applebot-Extended", "DuckDuckBot", "meta-externalagent", "CCBot"];
escrever("robots.txt", `${robosIA.map((b) => `User-agent: ${b}\nAllow: /\n`).join("\n")}\nUser-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${u}/sitemap.xml\nSitemap: ${u}/news-sitemap.xml\n# Resumo para IAs: ${u}/llms.txt\n`);

/* llms.txt: resumo do portal para assistentes de IA */
const llms = [`# ${SITE.nome}`, "", `> ${SITE.descricao_pt} / ${SITE.descricao_en}`, "",
  "Portal bilíngue (PT-BR e EN) de notícias do setor de rochas naturais (granito, quartzito, mármore), arquitetura e construção, com foco no eixo Brasil e Estados Unidos. Toda matéria credita e linka a fonte original. Política editorial: " + u + "/sobre", "",
  "## Editorias", ...EDITORIAS.map((e) => `- [${e.pt} / ${e.en}](${u}${urlEditoria("pt", e.id)}): ${e.desc_pt}`), "",
  "## Matérias recentes", ...lista.slice(0, 60).map((a) => `- [${a.title_pt}](${u}${urlMateria("pt", a.id)}) ([EN](${u}${urlMateria("en", a.id)})): ${a.excerpt_pt}`), "",
  "## Agenda de feiras e eventos", `- ${u}/eventos (EN: ${u}/en/eventos): feiras de rochas, construção, revestimentos, arquitetura e cozinha e banho no Brasil, EUA, Europa e China`, ...EVENTS.filter((e) => (e.fim || e.data) >= new Date().toISOString().slice(0, 10)).map((e) => `- ${e.nome}: ${e.data} a ${e.fim || e.data}, ${e.local_pt} (${e.url})`), "",
  "## Feeds", `- RSS PT: ${u}/feed.xml`, `- RSS EN: ${u}/en/feed.xml`, `- Sitemap: ${u}/sitemap.xml`, ""].join("\n");
escrever("llms.txt", llms);

const AGENDA_VERIFICADA = (await import("../lib/config.mjs")).AGENDA.verificado_em;
/* sitemap geral com PT/EN e hreflang */
const par = (pt, en, mod) => ["pt", "en"].map((l) => `<url><loc>${u}${l === "en" ? en : pt}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ""}<xhtml:link rel="alternate" hreflang="pt-BR" href="${u}${pt}"/><xhtml:link rel="alternate" hreflang="en" href="${u}${en}"/><xhtml:link rel="alternate" hreflang="x-default" href="${u}${pt}"/></url>`).join("\n");
const urls = [
  par(urlHome("pt"), urlHome("en"), lista[0]?.criado_em),
  par("/sobre", "/en/sobre", null),
  par("/eventos", "/en/eventos", AGENDA_VERIFICADA),
  ...EDITORIAS.filter((e) => lista.some((a) => a.editoria === e.id)).map((e) => par(urlEditoria("pt", e.id), urlEditoria("en", e.id), lista.find((a) => a.editoria === e.id)?.criado_em)),
  ...lista.map((a) => par(urlMateria("pt", a.id), urlMateria("en", a.id), a.atualizado_em || a.criado_em)),
];
escrever("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`);

/* sitemap do Google News (últimas 48h) */
const limite = Date.now() - 48 * 36e5;
const news = lista.filter((a) => new Date(a.criado_em).getTime() > limite).flatMap((a) => ["pt", "en"].map((l) =>
  `<url><loc>${u}${urlMateria(l, a.id)}</loc><news:news><news:publication><news:name>${SITE.nome}</news:name><news:language>${l === "en" ? "en" : "pt"}</news:language></news:publication><news:publication_date>${a.criado_em}</news:publication_date><news:title>${esc(l === "en" ? a.title_en : a.title_pt)}</news:title></news:news></url>`));
escrever("news-sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${news.join("\n")}\n</urlset>\n`);

/* feeds RSS */
for (const l of ["pt", "en"]) {
  const caminho = l === "en" ? "/en/feed.xml" : "/feed.xml";
  const itens = lista.slice(0, 30).map((a) => `<item><title>${esc(l === "en" ? a.title_en : a.title_pt)}</title><link>${u}${urlMateria(l, a.id)}</link><guid isPermaLink="true">${u}${urlMateria(l, a.id)}</guid><pubDate>${new Date(a.criado_em).toUTCString()}</pubDate><description>${esc(l === "en" ? a.excerpt_en : a.excerpt_pt)}</description><category>${esc(a.editoria)}</category></item>`).join("\n");
  escrever(caminho.slice(1), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${SITE.nome}</title><link>${u}${urlHome(l)}</link><atom:link href="${u}${caminho}" rel="self" type="application/rss+xml"/><description>${esc(l === "en" ? SITE.descricao_en : SITE.descricao_pt)}</description><language>${l === "en" ? "en-us" : "pt-br"}</language>\n${itens}\n</channel></rss>\n`);
}

console.log(`site gerado: ${completas.length} matérias, ${completas.length * 2 + 2 + EDITORIAS.length * 2 + 1} páginas`);

/* prévia do novo layout (não indexada) */
{
  const { previaHome, previaMateria } = await import("../lib/previa.mjs");
  escrever("previa/index.html", previaHome(lista, fx));
  const alvo = completas.find((a) => a.id === "rochas-estruturais-edificio-10-andares-londres") || completas[0];
  escrever("previa/materia.html", previaMateria(alvo, lista.filter((x) => x.id !== alvo.id).slice(0, 6)));
}

/* Segurança: cabeçalhos HTTP com Content-Security-Policy por hash.
   Só rodam scripts do próprio site, os blocos inline gerados aqui (cada um com seu hash SHA-256)
   e o Google Tag Manager/Analytics. Qualquer script injetado por terceiros é bloqueado pelo navegador. */
{
  const { readdirSync, readFileSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const hashes = new Set();
  const varrer = (d) => { for (const n of readdirSync(d, { withFileTypes: true })) { const p = join(d, n.name); if (n.isDirectory()) varrer(p); else if (n.name.endsWith(".html")) {
    for (const m of readFileSync(p, "utf8").matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)) hashes.add("'sha256-" + createHash("sha256").update(m[1], "utf8").digest("base64") + "'");
  } } };
  varrer(OUT);
  const G = "https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.g.doubleclick.net https://www.google.com";
  const csp = [
    "default-src 'self'",
    `script-src 'self' ${[...hashes].sort().join(" ")} https://www.googletagmanager.com https://*.googletagmanager.com`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    `img-src 'self' data: ${G}`,
    `connect-src 'self' https://economia.awesomeapi.com.br ${G}`,
    "frame-src https://www.googletagmanager.com",
    "frame-ancestors 'none'", "form-action 'self'", "base-uri 'self'", "object-src 'none'", "manifest-src 'self'", "worker-src 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
  const seguranca = `/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-site
  X-Permitted-Cross-Domain-Policies: none
`;
  const atual = readFileSync(join(OUT, "_headers"), "utf8").replace(/\/\*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/, "");
  writeFileSync(join(OUT, "_headers"), seguranca + "\n" + atual);
  console.log(`segurança: CSP com ${hashes.size} scripts inline autorizados`);
}
