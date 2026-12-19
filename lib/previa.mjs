/* Prévia do novo layout (stonemagazine.com.br/previa). Não é indexada e não altera o site atual. */
import { EDITORIAS, SITE, EVENTS } from "./config.mjs";
import { esc, fmtData, urlMateria, urlEditoria, img, thumb, versao, edLabel, campo } from "./render.mjs";

const L = "pt";
const pedra = (id, grande = false) => `<span class="pedra pedra--${esc(id)}${grande ? " pedra--grande" : ""}" aria-hidden="true"></span>`;
const ed = (id) => `<span class="editoria">${pedra(id)}${esc(edLabel(id, L))}</span>`;
const data = (a) => `<time class="data" datetime="${a.criado_em}">${fmtData(a.criado_em, L)}</time>`;
const titulo = (a) => esc(campo(a, "title", L));
const NOMES_PEDRA = { mercado: "Preto São Gabriel", arquitetura: "Branco Dallas", exportacao: "Azul Macaúbas", construcao: "Amarelo Ornamental", tecnologia: "Verde Ubatuba", feiras: "Vermelho Brasília" };

function cabeca(tit, desc) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(tit)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&family=Schibsted+Grotesk:wght@400;500;600;700;800&display=swap">
<link rel="stylesheet" href="${versao("/assets/previa.css")}">
</head>
<body>
<div class="aviso"><div class="envolve"><span>Prévia do novo layout. O site atual continua no ar.</span><span><a href="/previa/">Página inicial</a> &nbsp; <a href="/previa/materia">Matéria</a> &nbsp; <a href="/">Ver site atual</a></span></div></div>`;
}

function topo(ativa = "") {
  return `<header class="topo">
  <div class="envolve">
    <div class="linha1">
      <a href="/previa/" class="marca" aria-label="${SITE.nome}">STONE<b>MAGAZINE</b></a>
      <div class="acoes">
        <div class="idioma" aria-label="Idioma"><span>PT</span><a href="/en/" hreflang="en">EN</a></div>
        <a href="/contato" class="botao botao--claro so-largo">Fale com a redação</a>
        <a href="#boletim" class="botao">Assinar</a>
      </div>
    </div>
    <nav class="menu" aria-label="Editorias">${EDITORIAS.map((e) => `<a href="${urlEditoria(L, e.id)}"${e.id === ativa ? ' aria-current="page"' : ""}>${pedra(e.id)}${esc(e.pt)}</a>`).join("")}<a href="/eventos">Agenda de feiras</a></nav>
  </div>
</header>`;
}

function faixaMercado(cambio) {
  const fx = (cambio || []).slice(0, 3).map((c) => `<div class="indicador"><small>${esc({ "USD/BRL": "Dólar", "EUR/BRL": "Euro", "CNY/BRL": "Yuan" }[c.label] || c.label)}</small><strong>R$ ${c.valor.toFixed(3).replace(".", ",")} <span class="${c.var >= 0 ? "sobe" : "desce"}">${c.var >= 0 ? "+" : ""}${c.var.toFixed(2).replace(".", ",")}%</span></strong></div>`).join("");
  const hoje = new Date().toISOString().slice(0, 10);
  const prox = EVENTS.filter((e) => e.data >= hoje).sort((a, b) => a.data.localeCompare(b.data))[0];
  const dias = prox ? Math.ceil((new Date(prox.data) - new Date(hoje)) / 864e5) : null;
  return `<section class="mercado" aria-label="Mercado em números"><div class="envolve">
    ${fx || '<div class="indicador"><small>Dólar em reais</small><strong>carregando</strong></div>'}
    ${prox ? `<div class="indicador"><small>Próxima feira</small><strong>${esc(prox.nome)}, em ${dias} dias</strong></div>` : ""}
    <div class="indicador"><small>Exportação de rochas (Comex Stat)</small><strong>dado mensal, em breve</strong></div>
    <div class="indicador indicador--patro"><small>Indicador patrocinado (espaço 1)</small><strong>Sua marca aqui</strong></div>
  </div></section>`;
}

const peca = (a) => `<article class="peca"><a href="/previa/materia">
  <img src="${img(a)}" alt="" width="1200" height="800" loading="lazy" decoding="async">
  ${ed(a.editoria)}<h3>${titulo(a)}</h3>${data(a)}</a></article>`;
const item = (a) => `<article class="item"><a href="${urlMateria(L, a.id)}"><h3>${titulo(a)}</h3>${data(a)}</a><img src="${thumb(a)}" alt="" width="96" height="72" loading="lazy"></article>`;

function material() {
  return `<section class="material" aria-label="Material da semana, conteúdo patrocinado">
  <div class="chapa"><span>Foto da chapa enviada pelo patrocinador</span></div>
  <div class="txt">
    <div class="patrocinado-rotulo">Patrocinado · Material da semana</div>
    <h2>Nome comercial do material</h2>
    <p>Espaço para a empresa apresentar um material do portfólio com foto de chapa, ficha técnica e contato comercial, no mesmo padrão visual das matérias.</p>
    <dl class="ficha"><div><dt>Tipo</dt><dd>Quartzito</dd></div><div><dt>Origem</dt><dd>Espírito Santo</dd></div><div><dt>Acabamentos</dt><dd>Polido, levigado</dd></div><div><dt>Formato</dt><dd>Chapa 2 cm e 3 cm</dd></div></dl>
    <a href="/contato" class="botao">Ver ficha técnica</a>
    <p class="exemplo" style="margin-top:14px">Exemplo de espaço patrocinado (espaço 2)</p>
  </div>
</section>`;
}

function agendaLateral() {
  const hoje = new Date().toISOString().slice(0, 10);
  const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return EVENTS.filter((e) => e.data >= hoje).sort((a, b) => a.data.localeCompare(b.data)).slice(0, 4).map((e) =>
    `<li><div class="dia">${+e.data.slice(8, 10)}<small>${meses[+e.data.slice(5, 7) - 1]}</small></div><div><strong>${esc(e.nome)}</strong><span>${esc(e.local_pt || "")}</span></div></li>`).join("");
}

export function previaHome(lista, cambio) {
  const [d, ...resto] = lista;
  const trio = resto.slice(0, 3);
  const usados = new Set([d.id, ...trio.map((a) => a.id)]);
  const secoes = EDITORIAS.map((e) => {
    const itens = lista.filter((a) => a.editoria === e.id && !usados.has(a.id)).slice(0, 4);
    if (!itens.length) return "";
    itens.forEach((a) => usados.add(a.id));
    const [p, ...l] = itens;
    return `<section class="secao" aria-labelledby="s-${e.id}">
      <div class="secao-topo"><h2 id="s-${e.id}">${pedra(e.id, true)}${esc(e.pt)}</h2><a class="ver" href="${urlEditoria(L, e.id)}">Ver todas</a></div>
      <div class="secao-grade">${peca(p)}<div class="lista">${l.map(item).join("")}</div></div>
    </section>`;
  }).join("");
  return cabeca(`Prévia do novo layout | ${SITE.nome}`, "Prévia do novo layout da Stone Magazine") + topo() + faixaMercado(cambio) + `
<main id="conteudo">
  <div class="envolve">
    <section class="destaque" aria-label="Destaque">
      <a href="/previa/materia"><img src="${img(d)}" alt="" width="1200" height="900" fetchpriority="high"></a>
      <div><a href="/previa/materia">${ed(d.editoria)}<h1>${titulo(d)}</h1></a><p class="linha-fina">${esc(campo(d, "excerpt", L))}</p>${data(d)}${d.img_credito ? `<p class="credito">${esc(d.img_credito)}</p>` : ""}</div>
    </section>
    <section class="trio" aria-label="Também em destaque">${trio.map(peca).join("")}</section>
    ${material()}
    <div class="miolo">
      <div>${secoes}</div>
      <aside class="coluna">
        <div><h2>Mais recentes</h2><ol class="recentes">${lista.slice(0, 5).map((a) => `<li><a href="${urlMateria(L, a.id)}">${titulo(a)}</a><time datetime="${a.criado_em}">${fmtData(a.criado_em, L)}</time></li>`).join("")}</ol></div>
        <div class="vitrine"><div class="patrocinado-rotulo">Patrocinado</div><div class="logo">Logo do patrocinador</div><p>Mensagem curta da marca, com link para o site ou catálogo.</p><p class="exemplo">Exemplo de espaço patrocinado (espaço 3)</p></div>
        <div><h2>Próximas feiras</h2><ul class="agenda">${agendaLateral()}</ul><p style="margin:12px 0 0;font:500 14px var(--sans)"><a href="/eventos" style="color:var(--azul)">Ver agenda completa</a></p></div>
      </aside>
    </div>
  </div>
  <section class="escura" aria-label="Projeto em destaque, conteúdo patrocinado">
    <div class="projeto">
      <div class="chapa"><span>Foto do projeto enviada pelo patrocinador</span></div>
      <div class="txt">
        <div class="patrocinado-rotulo">Patrocinado · Projeto em destaque</div>
        <h2>Um projeto com pedra brasileira, contado pela empresa que forneceu o material</h2>
        <p>Formato de reportagem de marca: fotos do projeto, arquiteto, material especificado e desafios técnicos. Sempre identificado como conteúdo patrocinado.</p>
        <a href="/contato" class="botao">Conhecer o projeto</a>
        <p class="exemplo" style="margin-top:16px">Exemplo de espaço patrocinado (espaço 4)</p>
      </div>
    </div>
  </section>
  <section class="boletim" id="boletim" aria-labelledby="b-tit"><div class="envolve">
    <div><h2 id="b-tit">O que moveu o mercado de rochas nas Américas, toda segunda</h2><p>Curadoria bilíngue com fonte creditada, para quem produz, exporta, especifica ou compra pedra.</p></div>
    <div><form method="post" action="/api/newsletter"><label class="sr" for="b-email">Seu e-mail</label><input id="b-email" type="email" name="email" required placeholder="seu@email.com" autocomplete="email"><input type="hidden" name="idioma" value="pt"><input type="text" name="empresa_site" tabindex="-1" autocomplete="off" class="sr" aria-hidden="true"><button class="botao" type="submit">Assinar grátis</button></form>
    <div class="oferecido">Boletim oferecido por <i>Logo</i> <span class="exemplo">(espaço 5)</span></div></div>
  </div></section>
</main>` + mapaEspacos() + rodape();
}

export function previaMateria(a, relacionadas) {
  const corpo = (a.body_pt || []);
  const palavras = corpo.join(" ").split(/\s+/).length;
  const minutos = Math.max(1, Math.round(palavras / 200));
  const meio = Math.min(2, corpo.length - 1);
  const paragrafos = corpo.map((p, i) => `<p>${esc(p)}</p>` + (i === meio ? `<aside class="parceiro" aria-label="Conteúdo de parceiro"><div class="chapa"></div><div><div class="patrocinado-rotulo">Patrocinado</div><strong>Título curto da mensagem do parceiro</strong><span>Exemplo de espaço patrocinado dentro da matéria (espaço 6)</span></div></aside>` : "")).join("\n");
  const url = `https://stonemagazine.com.br${urlMateria(L, a.id)}`;
  const t = campo(a, "title", L);
  const nomeFonte = String(a.fonte?.nome || "").split(/\s+[-|–]\s+/)[0];
  return cabeca(`${t} | Prévia | ${SITE.nome}`, campo(a, "excerpt", L)) + `<div class="progresso" id="progresso" aria-hidden="true"></div>` + topo(a.editoria) + `
<main id="conteudo">
  <article>
    <header class="materia-topo">
      ${ed(a.editoria)}
      <h1>${esc(t)}</h1>
      <p class="linha-fina">${esc(campo(a, "excerpt", L))}</p>
      <div class="assinatura"><span><strong>Redação Stone Magazine</strong></span><span>${fmtData(a.criado_em, L, true)}</span><span>Leitura de ${minutos} min</span></div>
    </header>
    <figure class="foto-grande" style="margin-top:0;margin-bottom:0"><img src="${img(a)}" alt="" width="1200" height="675" fetchpriority="high">${a.img_credito ? `<figcaption class="credito">${esc(a.img_credito)}</figcaption>` : ""}</figure>
    <div class="texto">
      ${paragrafos}
      <div class="compartilhar" aria-label="Compartilhar">
        <a href="https://api.whatsapp.com/send?text=${encodeURIComponent(t + " " + url)}" target="_blank" rel="noopener">WhatsApp</a>
        <a href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}" target="_blank" rel="noopener">LinkedIn</a>
        <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}" target="_blank" rel="noopener">Facebook</a>
        <a href="mailto:?subject=${encodeURIComponent(t)}&body=${encodeURIComponent(url)}">E-mail</a>
      </div>
      ${a.fonte?.url ? `<p class="nota-fonte">Fonte: <a href="${esc(/^https?:\/\//.test(a.fonte.url) ? a.fonte.url : "#")}" target="_blank" rel="noopener">${esc(nomeFonte)}</a>. Redação Stone Magazine, com apoio de IA.</p>` : ""}
    </div>
    <div class="apresentado"><div><span>A editoria ${esc(edLabel(a.editoria, L))} é apresentada por</span><i>Logo (espaço 7)</i></div></div>
  </article>
  <section class="relacionadas"><div class="envolve"><h2>Leia também</h2><div class="trilho">${relacionadas.map(peca).join("")}</div></div></section>
</main>
<script>(function(){var b=document.getElementById("progresso");function f(){var h=document.documentElement,m=h.scrollHeight-h.clientHeight;b.style.width=(m>0?h.scrollTop/m*100:0)+"%";}addEventListener("scroll",f,{passive:true});f();})();</script>` + mapaEspacos() + rodape();
}

function mapaEspacos() {
  return `<section class="mapa" aria-labelledby="m-tit"><div class="envolve">
  <h2 id="m-tit">Espaços de patrocínio previstos nesta prévia</h2>
  <p>Todos seguem o visual editorial do site e levam a marcação "Patrocinado", como pede o CONAR. Nesta prévia eles aparecem com textos de exemplo.</p>
  <ol>
    <li><strong>Indicador patrocinado</strong><span>Na faixa de mercado, em todas as páginas. Marca ao lado do câmbio e da exportação.</span></li>
    <li><strong>Material da semana</strong><span>Na home, com foto de chapa, ficha técnica e botão para o catálogo.</span></li>
    <li><strong>Vitrine lateral</strong><span>Na coluna da home, com logo e mensagem curta.</span></li>
    <li><strong>Projeto em destaque</strong><span>Faixa escura em largura total. Reportagem de marca sobre uma obra com o material do patrocinador.</span></li>
    <li><strong>Boletim oferecido por</strong><span>Logo no cadastro do boletim e no e-mail semanal.</span></li>
    <li><strong>Conteúdo de parceiro na matéria</strong><span>Um bloco discreto no meio do texto.</span></li>
    <li><strong>Editoria apresentada por</strong><span>Cota de uma editoria inteira, por exemplo Exportação ou Arquitetura, com logo em todas as matérias dela.</span></li>
  </ol>
  <p style="margin-top:20px">As cores das editorias vêm de rochas brasileiras: ${EDITORIAS.map((e) => `${esc(e.pt)}, ${NOMES_PEDRA[e.id] || ""}`).join("; ")}.</p>
</div></section>`;
}

function rodape() {
  return `<footer class="rodape"><div class="envolve">
  <div><div class="marca">STONE<b>MAGAZINE</b></div><p style="margin:10px 0 0;max-width:30em">Notícias e inteligência do setor de rochas naturais, arquitetura e construção, no Brasil e nos Estados Unidos.</p></div>
  <div><h3>Editorias</h3>${EDITORIAS.map((e) => `<a href="${urlEditoria(L, e.id)}">${esc(e.pt)}</a>`).join("")}</div>
  <div><h3>A Stone Magazine</h3><a href="/sobre">Sobre</a><a href="/contato">Fale com a redação</a><a href="/eventos">Agenda de feiras</a><a href="/feed.xml">RSS</a></div>
</div></footer>
</body></html>`;
}
