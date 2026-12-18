import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
/* =========================================================
   Stone Magazine · páginas renderizadas no servidor (SEO)
   PT em /  ·  EN em /en/
   ========================================================= */
import { SITE, EDITORIAS, EVENTS, siteUrl } from "./config.mjs";

export const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const T = (lang, pt, en) => (lang === "en" ? en : pt);
const base = (lang) => (lang === "en" ? "/en" : "");
export const urlHome = (lang) => (lang === "en" ? "/en/" : "/");
export const urlMateria = (lang, id) => `${base(lang)}/materia/${id}`;
export const urlEditoria = (lang, id) => `${base(lang)}/editoria/${id}`;
const campo = (a, k, lang) => a[`${k}_${lang}`] || a[`${k}_pt`] || "";
const edLabel = (id, lang) => { const e = EDITORIAS.find((x) => x.id === id); return e ? T(lang, e.pt, e.en) : id; };
/* 3 variações de imagem por editoria, escolhidas de forma estável pelo id da matéria */
/* versão da foto no endereço (?v=...): quando a imagem é trocada, o navegador e a Cloudflare buscam a nova na hora */
const versoes = new Map();
function versao(caminho) {
  if (!versoes.has(caminho)) {
    try { versoes.set(caminho, createHash("md5").update(readFileSync(join(PUBLIC_DIR, caminho))).digest("hex").slice(0, 8)); }
    catch { versoes.set(caminho, ""); }
  }
  const v = versoes.get(caminho);
  return v ? `${caminho}?v=${v}` : caminho;
}
const img = (a) => (a.img ? versao(a.img) : imgPadrao(a));
const imgPadrao = (a) => {
  const ed = EDITORIAS.some((e) => e.id === a.editoria) ? a.editoria : "mercado";
  let h = 0; for (const c of String(a.id || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `/assets/img/${ed}-${(h % 3) + 1}.jpg`;
};
const thumb = (a) => (a.img ? versao(a.img.replace(/\.jpg$/, "-t.jpg")) : imgPadrao(a));
const TZ = "America/Sao_Paulo";

export function fmtData(iso, lang, comHora = false) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T12:00:00-03:00" : iso);
  const o = { day: "2-digit", month: "short", year: "numeric", timeZone: TZ };
  if (comHora) Object.assign(o, { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleString(lang === "en" ? "en-US" : "pt-BR", o).replace(" de ", " ").replace(".", "");
}

/* ---------------- HEAD ---------------- */
function head({ lang, title, desc, path, alt, imagem = "/assets/img/og.jpg", tipo = "website", jsonld = [], noindex = false, extra = "" }) {
  const u = siteUrl();
  const canon = u + path;
  const hreflang = alt ? `
<link rel="alternate" hreflang="pt-BR" href="${u}${alt.pt}">
<link rel="alternate" hreflang="en" href="${u}${alt.en}">
<link rel="alternate" hreflang="x-default" href="${u}${alt.pt}">` : "";
  return `<!DOCTYPE html>
<html lang="${lang === "en" ? "en" : "pt-BR"}">
<head>
<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-M9V73RMD"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());</script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canon}">${hreflang}
<meta name="robots" content="${noindex ? "noindex, follow" : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"}">
<meta property="og:site_name" content="${SITE.nome}">
<meta property="og:locale" content="${lang === "en" ? "en_US" : "pt_BR"}">
<meta property="og:type" content="${tipo}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canon}">
<meta property="og:image" content="${u}${imagem}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="675">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0F1E33">
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${SITE.nome}" href="${u}${lang === "en" ? "/en/feed.xml" : "/feed.xml"}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Libre+Franklin:wght@600;700;800;900&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&family=IBM+Plex+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="/assets/app.css">${extra}
<script src="/assets/ticker.js" defer></script>
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, "\\u003c")}</script>`).join("\n")}
</head>
<body class="font-serif text-ink bg-paper antialiased">
<a href="#conteudo" class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:bg-panel focus:p-2">${T(lang, "Pular para o conteúdo", "Skip to content")}</a>`;
}

/* ---------------- TICKER (câmbio real) ---------------- */
function ticker(cambio, lang) {
  if (!cambio || !cambio.length) return "";
  const item = (c) => {
    const cor = c.var > 0 ? "text-emerald-300" : c.var < 0 ? "text-red-300" : "text-sky-200";
    const seta = c.var > 0 ? "▲" : c.var < 0 ? "▼" : "";
    return `<span data-fx="${c.label.replace("/", "")}">${c.label} <span class="${cor}">${seta} ${c.valor.toLocaleString(lang === "en" ? "en-US" : "pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} <span class="text-paper/50">(${c.var > 0 ? "+" : ""}${c.var.toFixed(2)}%)</span></span></span>`;
  };
  const bloco = (oculto) => `<span class="flex gap-10 px-6"${oculto ? ' aria-hidden="true"' : ""}>${cambio.map(item).join("")}</span>`;
  return `
<div class="bg-navy text-paper overflow-hidden border-b border-copper/40" role="region" aria-label="${T(lang, "Câmbio", "Exchange rates")}">
  <div class="max-w-[1180px] mx-auto flex items-stretch">
    <div class="hidden sm:flex items-center px-4 py-2 bg-copper text-white font-mono text-[11px] font-medium shrink-0 uppercase tracking-[.18em]">${T(lang, "Câmbio", "FX")}</div>
    <div class="relative overflow-hidden flex-1"><div class="ticker-track whitespace-nowrap flex font-mono text-[12px] py-2">${bloco(false)}${bloco(true)}</div></div>
    <div class="hidden md:flex items-center px-4 font-mono text-[10px] text-paper/50 border-l border-white/10 shrink-0" id="fx-hora">AwesomeAPI</div>
  </div>
</div>`;
}

/* ---------------- HEADER / FOOTER ---------------- */
function header(lang, alt, ativa = "") {
  const nav = EDITORIAS.map((e) => {
    const on = e.id === ativa;
    return `<a href="${urlEditoria(lang, e.id)}" class="${on ? "text-ink border-copper" : "border-transparent hover:text-ink"} border-b-2 pb-1 whitespace-nowrap"${on ? ' aria-current="page"' : ""}>${esc(T(lang, e.pt, e.en))}</a>`;
  }).join("");
  const outro = lang === "en" ? { href: alt?.pt || "/", label: "PT" } : { href: alt?.en || "/en/", label: "EN" };
  return `
<header class="bg-paper/95 backdrop-blur border-b border-line sticky top-0 z-40">
  <div class="max-w-[1180px] mx-auto px-4 lg:px-6">
    <div class="flex items-center justify-between py-3">
      <a href="${urlHome(lang)}" class="flex items-baseline gap-2" aria-label="${SITE.nome}">
        <span class="font-display font-black text-2xl tracking-tight leading-none">STONE<span class="font-semibold text-copper">MAGAZINE</span></span>
      </a>
      <div class="flex items-center gap-2 sm:gap-3">
        <nav aria-label="${T(lang, "Idioma", "Language")}" class="flex items-center gap-1 font-mono text-[11px] border border-line rounded-full p-0.5 bg-panel">
          <span class="px-2.5 py-1 rounded-full bg-ink text-paper">${lang === "en" ? "EN" : "PT"}</span>
          <a href="${outro.href}" hreflang="${lang === "en" ? "pt-BR" : "en"}" class="px-2.5 py-1 rounded-full text-inksoft hover:text-ink">${outro.label}</a>
        </nav>
        <a href="${lang === "en" ? "/en/contato" : "/contato"}" class="font-display font-bold text-[12px] uppercase tracking-[.14em] px-3 py-2 rounded-sm border border-ink text-ink hover:bg-ink hover:text-paper transition-colors">${T(lang, "Contato", "Contact")}</a>
        <a href="#newsletter" class="hidden sm:inline-block font-display font-bold text-[12px] uppercase tracking-[.14em] px-3.5 py-2 rounded-sm bg-copper text-white hover:bg-copperd transition-colors">${T(lang, "Assine grátis", "Free newsletter")}</a>
      </div>
    </div>
    <nav aria-label="${T(lang, "Editorias", "Sections")}" class="flex items-center gap-5 overflow-x-auto pb-2.5 -mb-px font-display font-semibold text-[13px] uppercase tracking-[.12em] text-inksoft">${nav}</nav>
  </div>
</header>`;
}

function newsletter(lang) {
  return `
<section id="newsletter" class="py-10" aria-labelledby="nl-titulo">
  <div class="rounded-md bg-navy text-paper px-6 py-8 lg:px-10 grid lg:grid-cols-[1.4fr_1fr] gap-6 items-center">
    <div>
      <p class="font-mono text-[11px] uppercase tracking-[.18em] text-copper mb-2">${T(lang, "Boletim semanal gratuito", "Free weekly briefing")}</p>
      <h2 id="nl-titulo" class="font-display font-extrabold text-2xl lg:text-3xl leading-tight mb-2">${T(lang, "O que moveu o mercado de rochas nas Américas, toda segunda", "What moved the stone market across the Americas, every Monday")}</h2>
      <p class="text-paper/75 text-sm">${T(lang, "Curadoria bilíngue com fonte creditada, para quem produz, exporta, especifica ou compra pedra.", "Bilingual curation with credited sources, for those who produce, export, specify or buy stone.")}</p>
    </div>
    <form name="newsletter" method="POST" action="/api/newsletter" class="flex flex-col gap-2">
      <input type="hidden" name="idioma" value="${lang}">
      <p class="hidden"><label>Não preencha <input name="empresa_site"></label></p>
      <label for="nl-email" class="sr-only">E-mail</label>
      <input id="nl-email" name="email" type="email" required autocomplete="email" placeholder="${T(lang, "seu@email.com", "you@company.com")}" class="w-full bg-panel text-ink rounded-sm px-4 py-3 font-mono text-sm border border-transparent focus:border-copper">
      <button type="submit" class="w-full font-display font-bold text-[12px] uppercase tracking-[.14em] px-4 py-3 rounded-sm bg-copper text-white hover:bg-copperd transition-colors">${T(lang, "Quero receber", "Sign me up")}</button>
      <span class="font-mono text-[10px] text-paper/50">${T(lang, "grátis · sem spam · cancele quando quiser", "free · no spam · unsubscribe anytime")}</span>
    </form>
  </div>
</section>`;
}

function footer(lang) {
  const eds = EDITORIAS.map((e) => `<li><a href="${urlEditoria(lang, e.id)}" class="hover:text-paper">${esc(T(lang, e.pt, e.en))}</a></li>`).join("");
  return `
<footer class="bg-navy text-paper/70 mt-6">
  <div class="max-w-[1180px] mx-auto px-4 lg:px-6 py-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-8 text-sm">
    <div>
      <p class="font-display font-black text-xl text-paper mb-2">STONE<span class="font-semibold text-copper">MAGAZINE</span></p>
      <p class="text-paper/60 leading-relaxed">${T(lang, SITE.claim_pt, SITE.claim_en)}</p>
    </div>
    <div>
      <p class="font-display font-bold text-[12px] uppercase tracking-[.18em] text-copper mb-3">${T(lang, "Editorias", "Sections")}</p>
      <ul class="space-y-1.5">${eds}</ul>
    </div>
    <div>
      <p class="font-display font-bold text-[12px] uppercase tracking-[.18em] text-copper mb-3">${T(lang, "Transparência editorial", "Editorial transparency")}</p>
      <p class="text-paper/60 text-[13px] leading-relaxed">${T(lang,
        "As matérias são produzidas pela Redação Stone Magazine com apoio de inteligência artificial, a partir de fatos publicados por fontes do setor. Toda matéria credita e linka a fonte original.",
        "Stories are produced by the Stone Magazine newsroom with the help of artificial intelligence, based on facts published by industry sources. Every story credits and links the original source.")}</p>
      <a href="${lang === "en" ? "/en/contato" : "/contato"}" class="inline-block mt-3 font-display font-bold text-[12px] uppercase tracking-[.14em] px-4 py-2 rounded-sm bg-copper text-white hover:bg-copperd">${T(lang, "Fale com a redação", "Contact the newsroom")}</a>
      <p class="mt-3 font-mono text-[12px]"><a href="${lang === "en" ? "/en/sobre" : "/sobre"}" class="hover:text-paper">${T(lang, "Sobre e política editorial", "About and editorial policy")}</a> · <a href="${lang === "en" ? "/en/feed.xml" : "/feed.xml"}" class="hover:text-paper">RSS</a> · <a href="/sitemap.xml" class="hover:text-paper">Sitemap</a></p>
    </div>
  </div>
  <div class="border-t border-white/10">
    <div class="max-w-[1180px] mx-auto px-4 lg:px-6 py-4 font-mono text-[11px] text-paper/40">© ${new Date().getFullYear()} Stone Magazine · stonemagazine.com.br</div>
  </div>
</footer>
</body>
</html>`;
}

/* ---------------- COMPONENTES ---------------- */
function card(a, lang) {
  return `
<article class="card-hover bg-panel rounded-md overflow-hidden border border-line">
  <a href="${urlMateria(lang, a.id)}" class="block">
    <img src="${img(a)}" alt="" width="1200" height="675" loading="lazy" decoding="async" class="w-full aspect-[16/9] object-cover">
    <div class="p-4">
      <p class="font-display font-bold text-[11px] uppercase tracking-[.14em] text-steel mb-1.5">${esc(edLabel(a.editoria, lang))}</p>
      <h3 class="font-serif font-semibold text-lg leading-snug mb-2">${esc(campo(a, "title", lang))}</h3>
      <p class="font-mono text-[11px] text-inksoft border-t border-line pt-2.5 mt-2 flex justify-between gap-2"><time datetime="${a.criado_em}">${fmtData(a.criado_em, lang)}</time><span class="truncate">${T(lang, "via", "via")} ${esc(a.fonte?.nome || SITE.nome)}</span></p>
    </div>
  </a>
</article>`;
}

function agenda(lang) {
  const hoje = new Date().toISOString().slice(0, 10);
  const prox = EVENTS.filter((e) => (e.fim || e.data) >= hoje).sort((a, b) => a.data.localeCompare(b.data)).slice(0, 4);
  if (!prox.length) return "";
  return `
<h2 class="font-display font-extrabold text-[13px] uppercase tracking-[.18em] mb-1">${T(lang, "Agenda de feiras", "Trade show calendar")}</h2>
<div class="strata mb-2" aria-hidden="true"></div>
<ul class="mb-8">${prox.map((e) => {
    const d = new Date(e.data + "T12:00:00");
    const loc = lang === "en" ? "en-US" : "pt-BR";
    const dia = e.sem_dia ? "?" : d.toLocaleDateString(loc, { day: "2-digit" });
    const mes = d.toLocaleDateString(loc, { month: "short" }).replace(".", "");
    const nome = esc(T(lang, e.pt, e.en));
    return `<li class="flex gap-3 py-3 border-b border-line last:border-0">
      <div class="shrink-0 w-12 text-center bg-panel border border-line rounded-sm py-1"><div class="font-display font-black text-lg leading-none">${dia}</div><div class="font-mono text-[10px] uppercase text-steel">${mes}</div></div>
      <div><p class="font-serif font-semibold text-[0.95rem] leading-snug">${e.url ? `<a href="${e.url}" rel="noopener" target="_blank" class="hover:text-steel">${nome}</a>` : nome}</p><p class="font-mono text-[11px] text-inksoft">${esc(T(lang, e.local_pt, e.local_en))}</p></div>
    </li>`;
  }).join("")}</ul>`;
}

/* ---------------- PÁGINAS ---------------- */
export function paginaHome(lang, lista, cambio) {
  const alt = { pt: "/", en: "/en/" };
  const u = siteUrl();
  const title = T(lang, "Stone Magazine: notícias do setor de rochas naturais, Brasil e EUA", "Stone Magazine: natural stone industry news, Brazil and USA");
  const desc = T(lang, SITE.descricao_pt, SITE.descricao_en);
  const jsonld = [
    { "@context": "https://schema.org", "@type": "NewsMediaOrganization", name: SITE.nome, url: u, logo: { "@type": "ImageObject", url: `${u}/assets/img/logo.png`, width: 600, height: 120 }, publishingPrinciples: `${u}/sobre`, ethicsPolicy: `${u}/sobre`, contactPoint: { "@type": "ContactPoint", contactType: "editorial", url: `${u}/contato` }, areaServed: ["BR", "US"], knowsAbout: ["natural stone", "rochas ornamentais", "granite", "quartzite", "marble", "architecture", "construction"] },
    { "@context": "https://schema.org", "@type": "WebSite", name: SITE.nome, url: u + urlHome(lang), inLanguage: lang === "en" ? "en" : "pt-BR" },
  ];

  let corpo;
  if (!lista.length) {
    corpo = `<section class="py-20 text-center max-w-xl mx-auto">
      <h1 class="font-display font-black text-3xl mb-3">${T(lang, "A redação está preparando as primeiras matérias", "Our newsroom is preparing the first stories")}</h1>
      <p class="text-inksoft">${T(lang, "Notícias do setor de rochas naturais, arquitetura e construção no Brasil e nos EUA. Assine o boletim para receber as primeiras edições.", "Natural stone, architecture and construction news from Brazil and the US. Subscribe to get the first editions.")}</p>
    </section>`;
  } else {
    const [d, ...resto] = lista;
    const lateral = resto.slice(0, 4);
    const grade = resto.slice(4, 10);
    const faixas = EDITORIAS.map((e) => {
      const itens = lista.filter((a) => a.editoria === e.id).slice(0, 3);
      if (!itens.length) return "";
      return `<section class="mb-10" aria-labelledby="ed-${e.id}">
        <div class="flex items-center justify-between border-t-4 border-ink pt-3 mb-5">
          <h2 id="ed-${e.id}" class="font-display font-extrabold text-lg uppercase tracking-[.14em] flex items-center gap-2.5"><span class="w-2.5 h-2.5 bg-copper inline-block" aria-hidden="true"></span><a href="${urlEditoria(lang, e.id)}" class="hover:text-steel">${esc(T(lang, e.pt, e.en))}</a></h2>
          <a href="${urlEditoria(lang, e.id)}" class="font-mono text-[12px] text-steel hover:text-copper">${T(lang, "ver editoria", "view section")} →</a>
        </div>
        <div class="grid sm:grid-cols-3 gap-5">${itens.map((a) => card(a, lang)).join("")}</div>
      </section>`;
    }).join("");

    corpo = `
<h1 class="sr-only">${esc(title)}</h1>
<section class="grid lg:grid-cols-[1.55fr_1fr] gap-8 py-8 border-b border-line" aria-label="${T(lang, "Destaques", "Top stories")}">
  <article>
    <a href="${urlMateria(lang, d.id)}" class="block group">
      <img src="${img(d)}" alt="" width="1200" height="675" fetchpriority="high" class="w-full aspect-[16/9] object-cover rounded-md mb-4">
      <p class="font-display font-bold text-[12px] uppercase tracking-[.14em] text-steel mb-2">${esc(edLabel(d.editoria, lang))}</p>
      <h2 class="font-serif font-semibold text-3xl lg:text-[2.4rem] leading-[1.1] mb-3 group-hover:text-steel transition-colors">${esc(campo(d, "title", lang))}</h2>
      <p class="text-inksoft text-lg leading-relaxed mb-4 max-w-2xl">${esc(campo(d, "excerpt", lang))}</p>
      <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-mono text-inksoft border-t border-line pt-3"><span class="text-ink font-medium whitespace-nowrap">${SITE.nome}</span><span>·</span><time datetime="${d.criado_em}">${fmtData(d.criado_em, lang, true)}</time><span class="sm:ml-auto truncate">${T(lang, "via", "via")} ${esc(d.fonte?.nome || "")}</span></p>
    </a>
  </article>
  <div class="flex flex-col divide-y divide-line">${lateral.map((a) => `
    <a href="${urlMateria(lang, a.id)}" class="group flex gap-4 py-3.5 first:pt-0 last:pb-0">
      <img src="${thumb(a)}" alt="" width="88" height="88" loading="lazy" class="shrink-0 w-[88px] h-[88px] object-cover rounded">
      <div>
        <p class="font-display font-bold text-[11px] uppercase tracking-[.14em] text-steel mb-1">${esc(edLabel(a.editoria, lang))}</p>
        <h3 class="font-serif font-semibold text-[1.02rem] leading-snug group-hover:text-steel transition-colors">${esc(campo(a, "title", lang))}</h3>
        <p class="font-mono text-[11px] text-inksoft mt-1.5"><time datetime="${a.criado_em}">${fmtData(a.criado_em, lang)}</time></p>
      </div>
    </a>`).join("")}
  </div>
</section>

<section class="grid lg:grid-cols-[1fr_300px] gap-10 py-8">
  <div>
    ${grade.length ? `<h2 class="font-display font-extrabold text-xl uppercase tracking-[.14em] mb-5">${T(lang, "Últimas do setor", "Latest in the sector")}</h2>
    <div class="grid sm:grid-cols-2 gap-6 mb-10">${grade.map((a) => card(a, lang)).join("")}</div>` : ""}
    ${faixas}
  </div>
  <aside class="lg:border-l lg:border-line lg:pl-8">
    <h2 class="font-display font-extrabold text-[13px] uppercase tracking-[.18em] mb-1">${T(lang, "Mais recentes", "Most recent")}</h2>
    <div class="strata mb-2" aria-hidden="true"></div>
    <ol class="mb-8">${lista.slice(0, 6).map((a, i) => `<li><a href="${urlMateria(lang, a.id)}" class="group flex gap-3 py-3 border-b border-line"><span class="font-display font-black text-2xl text-copper/60 leading-none w-7 shrink-0">${i + 1}</span><span class="font-serif font-semibold text-[0.95rem] leading-snug group-hover:text-steel">${esc(campo(a, "title", lang))}</span></a></li>`).join("")}</ol>
    ${agenda(lang)}
  </aside>
</section>`;
  }

  return head({ lang, title, desc, path: urlHome(lang), alt, jsonld }) + ticker(cambio, lang) + header(lang, alt) +
    `<main id="conteudo" class="max-w-[1180px] mx-auto px-4 lg:px-6">${corpo}${newsletter(lang)}</main>` + footer(lang);
}

export function paginaMateria(lang, a, relacionadas, cambio) {
  const u = siteUrl();
  const alt = { pt: urlMateria("pt", a.id), en: urlMateria("en", a.id) };
  const title = campo(a, "title", lang);
  const desc = campo(a, "excerpt", lang);
  const corpo = (a[`body_${lang}`] || a.body_pt || []).map((p) => `<p>${esc(p)}</p>`).join("\n");
  const fonte = { ...(a.fonte || {}) };
  if (!/^https?:\/\//i.test(fonte.url || "")) fonte.url = "";
  const jsonld = [
    {
      "@context": "https://schema.org", "@type": "NewsArticle",
      headline: title.slice(0, 110), description: desc, inLanguage: lang === "en" ? "en" : "pt-BR",
      image: [`${u}${img(a)}`], datePublished: a.criado_em, dateModified: a.atualizado_em || a.criado_em,
      author: { "@type": "Organization", name: SITE.autor, url: u },
      publisher: { "@type": "NewsMediaOrganization", name: SITE.nome, url: u, publishingPrinciples: `${u}/sobre`, logo: { "@type": "ImageObject", url: `${u}/assets/img/logo.png` } },
      mainEntityOfPage: { "@type": "WebPage", "@id": u + urlMateria(lang, a.id) },
      articleSection: edLabel(a.editoria, lang), keywords: (a.palavras_chave || []).join(", "),
      isBasedOn: fonte.url || undefined,
    },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE.nome, item: u + urlHome(lang) },
        { "@type": "ListItem", position: 2, name: edLabel(a.editoria, lang), item: u + urlEditoria(lang, a.editoria) },
        { "@type": "ListItem", position: 3, name: title },
      ],
    },
  ];
  const extra = `
<meta property="article:published_time" content="${a.criado_em}">
<meta property="article:modified_time" content="${a.atualizado_em || a.criado_em}">
<meta property="article:section" content="${esc(edLabel(a.editoria, lang))}">`;

  const html = `
<main id="conteudo">
  <article class="max-w-[760px] mx-auto px-4 lg:px-6 py-10">
    <nav aria-label="breadcrumb" class="font-display font-bold text-[12px] uppercase tracking-[.14em] text-steel mb-3">
      <a href="${urlHome(lang)}" class="hover:text-copper">${T(lang, "Início", "Home")}</a> <span class="text-inksoft">/</span> <a href="${urlEditoria(lang, a.editoria)}" class="hover:text-copper">${esc(edLabel(a.editoria, lang))}</a>
    </nav>
    <h1 class="font-serif font-semibold text-3xl lg:text-[2.5rem] leading-[1.12] mb-4">${esc(title)}</h1>
    <p class="text-inksoft text-xl leading-relaxed mb-5">${esc(desc)}</p>
    <p class="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[12px] text-inksoft border-y border-line py-3 mb-6">
      <span class="text-ink font-medium">${SITE.autor}</span><span>·</span><time datetime="${a.criado_em}">${fmtData(a.criado_em, lang, true)}</time>
      ${a.atualizado_em && a.atualizado_em !== a.criado_em ? `<span>· ${T(lang, "atualizado", "updated")} ${fmtData(a.atualizado_em, lang, true)}</span>` : ""}
    </p>
    <figure class="mb-8">
      <img src="${img(a)}" alt="${esc(a.img ? (lang === "en" ? a.title_en : a.title_pt) : edLabel(a.editoria, lang))}" width="1200" height="675" fetchpriority="high" class="w-full ${a.img ? "aspect-[16/9]" : "aspect-[3/1] object-bottom"} object-cover rounded-md">
      ${a.img_credito ? `<figcaption class="font-mono text-[11px] text-inksoft mt-2">${a.img_tipo === "ia" ? T(lang, "Imagem ilustrativa gerada por IA", "Illustrative AI-generated image") : `${esc(a.img_credito)}${a.img_licenca ? " · " + esc(a.img_licenca) : ""}${/^https?:\/\//.test(a.img_origem || "") ? ` · <a href="${esc(a.img_origem)}" rel="noopener nofollow" target="_blank" class="underline">${T(lang, "fonte da imagem", "image source")}</a>` : ""}`}</figcaption>` : ""}
    </figure>
    <div class="prosa font-serif text-[1.15rem] leading-relaxed text-ink">${corpo}</div>
    ${fonte.url ? `<aside class="mt-10 border border-steel/30 bg-panel rounded-md p-5 font-mono text-[13px]" aria-label="${T(lang, "Fonte", "Source")}">
      <p class="uppercase tracking-[.18em] text-[10px] text-steel mb-1">${T(lang, "Fonte original", "Original source")}</p>
      <a href="${esc(fonte.url)}" rel="noopener" target="_blank" class="text-ink underline decoration-steel/50 underline-offset-2 hover:text-steel">${esc(fonte.nome || fonte.url)}${fonte.titulo ? `: ${esc(fonte.titulo)}` : ""} ↗</a>
      <p class="text-inksoft mt-2 text-[12px] leading-relaxed">${T(lang,
        "Matéria produzida pela Redação Stone Magazine com apoio de inteligência artificial, a partir de informações publicadas pela fonte acima. Leia o material completo no original.",
        "Story produced by the Stone Magazine newsroom with the help of artificial intelligence, based on information published by the source above. Read the full piece at the original.")}</p>
    </aside>` : ""}
  </article>
  ${relacionadas.length ? `<section class="max-w-[1180px] mx-auto px-4 lg:px-6 pb-4" aria-labelledby="rel">
    <div class="strata mb-6" aria-hidden="true"></div>
    <h2 id="rel" class="font-display font-extrabold text-lg uppercase tracking-[.14em] mb-5">${T(lang, "Leia também", "Also read")}</h2>
    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">${relacionadas.map((x) => card(x, lang)).join("")}</div>
  </section>` : ""}
  <div class="max-w-[1180px] mx-auto px-4 lg:px-6">${newsletter(lang)}</div>
</main>`;
  return head({ lang, title: `${title} | ${SITE.nome}`, desc, path: urlMateria(lang, a.id), alt, imagem: img(a), tipo: "article", jsonld, extra }) +
    ticker(cambio, lang) + header(lang, alt, a.editoria) + html + footer(lang);
}

export function paginaEditoria(lang, ed, lista, cambio) {
  const alt = { pt: urlEditoria("pt", ed.id), en: urlEditoria("en", ed.id) };
  const nome = T(lang, ed.pt, ed.en);
  const desc = T(lang, ed.desc_pt, ed.desc_en);
  const u = siteUrl();
  const jsonld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: `${nome} | ${SITE.nome}`, description: desc, url: u + urlEditoria(lang, ed.id), inLanguage: lang === "en" ? "en" : "pt-BR" }];
  const html = `
<main id="conteudo" class="max-w-[1180px] mx-auto px-4 lg:px-6 py-10">
  <h1 class="font-display font-black text-3xl uppercase tracking-[.12em] mb-2">${esc(nome)}</h1>
  <p class="text-inksoft text-lg mb-4 max-w-2xl">${esc(desc)}</p>
  <div class="strata mb-8" aria-hidden="true"></div>
  ${lista.length ? `<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">${lista.map((a) => card(a, lang)).join("")}</div>`
    : `<p class="text-inksoft py-10">${T(lang, "Ainda não há matérias nesta editoria. Volte em breve.", "No stories in this section yet. Check back soon.")}</p>`}
  ${newsletter(lang)}
</main>`;
  return head({ lang, title: `${nome}: ${T(lang, "notícias", "news")} | ${SITE.nome}`, desc, path: urlEditoria(lang, ed.id), alt, jsonld, noindex: !lista.length }) +
    ticker(cambio, lang) + header(lang, alt, ed.id) + html + footer(lang);
}

export function pagina404(lang) {
  const alt = { pt: "/", en: "/en/" };
  return head({ lang, title: T(lang, "Página não encontrada | Stone Magazine", "Page not found | Stone Magazine"), desc: SITE.descricao_pt, path: "/404", alt, noindex: true }) +
    header(lang, alt) + `<main id="conteudo" class="max-w-[760px] mx-auto px-4 py-20 text-center">
      <h1 class="font-display font-black text-3xl mb-3">${T(lang, "Página não encontrada", "Page not found")}</h1>
      <p class="text-inksoft mb-6">${T(lang, "A matéria pode ter sido removida ou o endereço está incorreto.", "The story may have been removed or the address is wrong.")}</p>
      <a href="${urlHome(lang)}" class="font-display font-bold text-[12px] uppercase tracking-[.14em] px-5 py-3 rounded-sm bg-copper text-white hover:bg-copperd">${T(lang, "Voltar à capa", "Back to front page")}</a>
    </main>` + footer(lang);
}

export function paginaSobre(lang, total) {
  const alt = { pt: "/sobre", en: "/en/sobre" };
  const title = T(lang, "Sobre a Stone Magazine e política editorial", "About Stone Magazine and editorial policy");
  const desc = T(lang, "Quem somos, o que cobrimos, como as matérias são produzidas e como usamos inteligência artificial com transparência.", "Who we are, what we cover, how stories are produced and how we use artificial intelligence transparently.");
  const u = siteUrl();
  const blocos = lang === "en" ? [
    ["Who we are", "Stone Magazine is a bilingual news and intelligence portal covering the natural stone, architecture and construction sector in Brazil and the United States, based in Espírito Santo, the heart of Brazil's stone industry."],
    ["What we cover", "Market and prices, exports from Brazil to the US, architecture and design with natural stone, technology and machinery, and the main trade shows of the sector."],
    ["How stories are produced", "Our newsroom monitors industry sources and public data. Each story is written by the Stone Magazine newsroom with the help of artificial intelligence, based exclusively on facts published by the cited source, and is always credited and linked to the original. We do not copy third-party texts."],
    ["Images", "Images are, in order of preference: the photo published by the cited source itself (credited as Reproduction or Press handout, with a link to the original), photos from free image banks with commercial-use licenses (credited), or AI-generated illustrations, clearly labeled. If you hold the rights to an image and want it removed, use the contact form: it will be taken down promptly."],
    ["Corrections", "Found an error? Use the contact form (Contact button at the top of the page). Corrections are made promptly and the story is updated."],
  ] : [
    ["Quem somos", "A Stone Magazine é um portal bilíngue de notícias e inteligência do setor de rochas naturais, arquitetura e construção no Brasil e nos Estados Unidos, com base no Espírito Santo, o principal polo de rochas do país."],
    ["O que cobrimos", "Mercado e preços, exportação do Brasil para os EUA, arquitetura e design com pedra natural, tecnologia e máquinas, e as principais feiras do setor."],
    ["Como as matérias são produzidas", "A redação monitora fontes do setor e dados públicos. Cada matéria é escrita pela Redação Stone Magazine com apoio de inteligência artificial, exclusivamente a partir de fatos publicados pela fonte citada, sempre com crédito e link para o original. Não copiamos textos de terceiros."],
    ["Imagens", "As imagens são, por ordem de preferência: a foto publicada pela própria fonte citada (creditada como Reprodução ou Divulgação, com link para o original), fotos de bancos de imagens gratuitos com licença de uso comercial (creditadas) ou ilustrações geradas por IA, identificadas como tal. Se você detém os direitos de uma imagem e deseja a remoção, use o formulário de contato: ela será retirada com rapidez."],
    ["Correções", "Encontrou um erro? Use o formulário de contato (botão Contato no topo da página). As correções são feitas com rapidez e a matéria é atualizada."],
  ];
  const jsonld = [{ "@context": "https://schema.org", "@type": "AboutPage", name: title, url: u + alt[lang === "en" ? "en" : "pt"], inLanguage: lang === "en" ? "en" : "pt-BR", about: { "@type": "NewsMediaOrganization", name: SITE.nome, url: u } }];
  const html = `
<main id="conteudo" class="max-w-[760px] mx-auto px-4 lg:px-6 py-12">
  <h1 class="font-display font-black text-3xl mb-3">${esc(title)}</h1>
  <p class="text-inksoft text-lg mb-8">${esc(desc)}</p>
  ${blocos.map(([h, p]) => `<section class="mb-7"><h2 class="font-display font-extrabold text-lg uppercase tracking-[.12em] mb-2">${esc(h)}</h2><p class="font-serif text-[1.1rem] leading-relaxed">${esc(p)}</p></section>`).join("")}
  <p class="font-mono text-[12px] text-inksoft">${T(lang, "Matérias publicadas até agora", "Stories published so far")}: ${total}</p>
</main>`;
  return head({ lang, title: `${title} | ${SITE.nome}`, desc, path: alt[lang === "en" ? "en" : "pt"], alt, jsonld }) + header(lang, alt) + html + footer(lang);
}

export function paginaContato(lang) {
  const alt = { pt: "/contato", en: "/en/contato" };
  const title = T(lang, "Contato com a redação", "Contact the newsroom");
  const desc = T(lang, "Envie sugestão de pauta, correção, proposta de parceria ou contato de imprensa para a Stone Magazine.", "Send story tips, corrections, partnership proposals or press inquiries to Stone Magazine.");
  const assuntos = [["Sugestão de pauta", "Story tip"], ["Correção de matéria", "Correction"], ["Parceria ou anúncio", "Partnership or advertising"], ["Imprensa", "Press"], ["Outro", "Other"]];
  const campo = "w-full bg-panel rounded-sm px-4 py-3 font-serif text-[1rem] border border-line focus:border-steel";
  const rot = "block font-mono text-[11px] uppercase tracking-[.14em] text-inksoft mb-1";
  const html = `
<main id="conteudo" class="max-w-[720px] mx-auto px-4 lg:px-6 py-12">
  <h1 class="font-display font-black text-3xl mb-2">${esc(title)}</h1>
  <p class="text-inksoft text-lg mb-6">${esc(desc)}</p>
  <div id="aviso-ok" class="hidden mb-6 rounded-sm bg-emerald-50 text-emerald-800 p-4 font-mono text-[13px]">${T(lang, "Mensagem enviada. Obrigado! A redação responde pelo e-mail informado.", "Message sent. Thank you! The newsroom will reply to the e-mail you provided.")}</div>
  <div id="aviso-erro" class="hidden mb-6 rounded-sm bg-red-50 text-red-800 p-4 font-mono text-[13px]">${T(lang, "Confira os campos obrigatórios: nome, e-mail válido, mensagem com pelo menos 10 caracteres e o aceite de privacidade.", "Please check the required fields: name, valid e-mail, a message of at least 10 characters and the privacy consent.")}</div>
  <form method="POST" action="/api/contato" class="grid sm:grid-cols-2 gap-4 bg-panel border border-line rounded-md p-5 lg:p-6">
    <input type="hidden" name="idioma" value="${lang}">
    <p class="hidden"><label>Não preencha <input name="empresa_site" tabindex="-1" autocomplete="off"></label></p>
    <div><label for="c-nome" class="${rot}">${T(lang, "Nome", "Name")} *</label><input id="c-nome" name="nome" required maxlength="120" autocomplete="name" class="${campo}"></div>
    <div><label for="c-empresa" class="${rot}">${T(lang, "Empresa", "Company")}</label><input id="c-empresa" name="empresa" maxlength="120" autocomplete="organization" class="${campo}"></div>
    <div><label for="c-email" class="${rot}">E-mail *</label><input id="c-email" name="email" type="email" required maxlength="190" autocomplete="email" class="${campo}"></div>
    <div><label for="c-tel" class="${rot}">${T(lang, "WhatsApp / telefone", "Phone / WhatsApp")}</label><input id="c-tel" name="telefone" type="tel" maxlength="40" autocomplete="tel" class="${campo}"></div>
    <div class="sm:col-span-2"><label for="c-assunto" class="${rot}">${T(lang, "Assunto", "Subject")} *</label>
      <select id="c-assunto" name="assunto" required class="${campo}">${assuntos.map(([pt, en]) => `<option value="${pt}">${T(lang, pt, en)}</option>`).join("")}</select></div>
    <div class="sm:col-span-2"><label for="c-msg" class="${rot}">${T(lang, "Mensagem", "Message")} *</label><textarea id="c-msg" name="mensagem" required minlength="10" maxlength="5000" rows="6" class="${campo}"></textarea></div>
    <label class="sm:col-span-2 flex gap-2 items-start text-[13px] text-inksoft"><input type="checkbox" name="lgpd" required class="mt-1 accent-[#C05A24]"> <span>${T(lang, "Concordo que a Stone Magazine use estes dados apenas para responder ao meu contato, conforme a LGPD.", "I agree that Stone Magazine may use this data only to reply to my message.")} *</span></label>
    <button type="submit" class="sm:col-span-2 font-display font-bold text-[12px] uppercase tracking-[.14em] px-5 py-3 rounded-sm bg-copper text-white hover:bg-copperd">${T(lang, "Enviar mensagem", "Send message")}</button>
  </form>
  <script>(function(){var q=location.search;if(q.indexOf("ok=1")>-1)document.getElementById("aviso-ok").classList.remove("hidden");if(q.indexOf("erro=")>-1)document.getElementById("aviso-erro").classList.remove("hidden");})();</script>
</main>`;
  const jsonld = [{ "@context": "https://schema.org", "@type": "ContactPage", name: title, url: siteUrl() + alt[lang === "en" ? "en" : "pt"] }];
  return head({ lang, title: `${title} | ${SITE.nome}`, desc, path: alt[lang === "en" ? "en" : "pt"], alt, jsonld }) + header(lang, alt) + html + footer(lang);
}
