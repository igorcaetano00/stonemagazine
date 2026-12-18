/* Leitura de páginas de notícia: resolve links de agregadores e extrai o texto */

const UA = "Mozilla/5.0 (compatible; StoneMagazineBot/1.0; +https://stonemagazine.com.br)";
const NAV = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "-", mdash: "-", hellip: "...", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"' };
export function decodificar(s = "") {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m);
}
const limpar = (s = "") => decodificar(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/* Bing: http://www.bing.com/news/apiclick.aspx?...&url=https%3a%2f%2f... */
export function resolverBing(link) {
  try {
    const u = new URL(link);
    if (u.hostname.endsWith("bing.com") && u.searchParams.get("url")) return u.searchParams.get("url");
  } catch {}
  return link;
}

/* Google News: decodifica o link /rss/articles/<id> para a URL original */
export async function resolverGoogle(link) {
  try {
    const u = new URL(link);
    if (!u.hostname.endsWith("news.google.com")) return link;
    const id = u.pathname.split("/").pop();
    const pg = await fetch(`https://news.google.com/articles/${id}`, { headers: { "user-agent": NAV }, signal: AbortSignal.timeout(8000) });
    const html = await pg.text();
    const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
    const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (!sg || !ts) return null;
    const req = [[["Fbv4je", `["garturlreq",[["X","X",["X","X"],null,null,1,1,"US:en",null,1,null,null,null,null,null,0,1],"X","X",1,[1,1,1],1,1,null,0,0,null,0],"${id}",${ts},"${sg}"]`, null, "generic"]]];
    const r = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8", "user-agent": NAV },
      body: "f.req=" + encodeURIComponent(JSON.stringify(req)),
      signal: AbortSignal.timeout(8000),
    });
    const txt = await r.text();
    const bloco = txt.split("\n\n")[1];
    const dados = JSON.parse(JSON.parse(bloco)[0][2]);
    return dados?.[1] || null;
  } catch {
    return null;
  }
}

/* Lê a página e devolve título, nome do site e texto principal */
export async function lerPagina(link) {
  let url = resolverBing(link);
  if (/news\.google\.com/.test(url)) {
    const real = await resolverGoogle(url);
    if (!real) throw new Error("Não foi possível abrir o link do Google News. Cole o link original da matéria.");
    url = real;
  }

  const r = await fetch(url, {
    headers: { "user-agent": NAV, "accept-language": "pt-BR,pt;q=0.9,en;q=0.8", accept: "text/html,application/xhtml+xml" },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw new Error(`A página respondeu com erro ${r.status}. Ela pode bloquear leitura automática.`);
  const tipo = r.headers.get("content-type") || "";
  if (!tipo.includes("html")) throw new Error("O link não é uma página de texto (HTML).");

  let html = (await r.text()).slice(0, 1_500_000);
  const meta = (prop) =>
    html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, "i"))?.[1] ||
    html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, "i"))?.[1];

  const titulo = decodificar(meta("og:title") || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim();
  let siteNome = decodificar(meta("og:site_name") || "").trim();
  const urlFinal = r.url || url;
  if (!siteNome) siteNome = new URL(urlFinal).hostname.replace(/^www\./, "");
  const publicado = meta("article:published_time") || meta("og:updated_time") || null;
  const descricao = decodificar(meta("og:description") || meta("description") || "").trim();
  let imagem = decodificar(meta("og:image:secure_url") || meta("og:image") || meta("twitter:image") || "").trim();
  try { imagem = imagem ? new URL(imagem, urlFinal).toString() : ""; } catch { imagem = ""; }

  html = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  const corpo = html.match(/<article[\s\S]*?<\/article>/i)?.[0] || html;
  const paragrafos = [...corpo.matchAll(/<(p|h2|h3|li)[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => limpar(m[2]))
    .filter((t) => t.length > 40 && !/cookie|newsletter|assine|subscribe|todos os direitos|all rights reserved/i.test(t));

  let texto = [...new Set(paragrafos)].join("\n\n");
  if (texto.length < 400) texto = limpar(corpo);
  texto = texto.slice(0, 14000);
  if (texto.length < 300) throw new Error("A página não tem texto suficiente para produzir uma matéria (pode exigir login ou assinatura).");

  return { url: urlFinal, titulo, siteNome, texto, descricao, publicado, imagem };
}
