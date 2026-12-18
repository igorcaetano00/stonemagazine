/* Revisor: confere todas as matérias e corrige o que der sozinho.
   Uso: node scripts/revisor.mjs [--sem-ia]
   1. foto principal e miniatura: a miniatura é sempre refeita a partir da foto principal
   2. foto repetida entre matérias: refaz a imagem da matéria mais nova
   3. foto sem relação com a matéria (nota da IA): refaz a imagem
   4. crédito coerente com a origem da foto
   5. texto: acentos, travessão, tamanho de título e resumo, editoria válida
   6. matéria repetida (mesmo fato): despublica a mais nova
   O resultado vai para content/revisao.json e para o resumo do GitHub. */
import sharp from "sharp";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { todas, salvar, remover } from "../lib/store.mjs";
import { EDITORIAS } from "../lib/config.mjs";
import { obterImagem } from "../lib/imagens.mjs";
import { resumoActions, SITE_PUBLICO } from "./resumo.mjs";

const SEM_IA = process.argv.includes("--sem-ia") || !process.env.STONE_GEMINI_KEY;
const PUB = "public";
const achados = [];
const anotar = (a, tipo, detalhe, acao = "") => { achados.push({ id: a.id, titulo: a.title_pt, tipo, detalhe, acao }); console.log(`[${tipo}] ${a.id}: ${detalhe}${acao ? " -> " + acao : ""}`); };
const ia = SEM_IA ? null : await import("../lib/ia.mjs");

async function refazerImagem(a, motivo) {
  let cena = { cena: a.img_cena || a.title_en, busca: a.img_busca || "" };
  if (ia) { try { cena = await ia.descreverCena({ titulo: a.title_en, resumo: a.excerpt_en, corpo: (a.body_en || []).join("\n") }); } catch {} }
  let fonte = null;
  if (a.fonte?.url) {
    try { const { lerPagina } = await import("../lib/extrair.mjs"); const p = await lerPagina(a.fonte.url); fonte = { url: p.url, nome: a.fonte.nome || p.siteNome, imagem: p.imagem }; } catch {}
  }
  const f = await obterImagem({ id: a.id, editoria: a.editoria, busca: cena.busca, descricao: cena.cena, titulo: a.title_en, fonte });
  if (!f) return false;
  Object.assign(a, { img: f.img, img_credito: f.credito, img_licenca: f.licenca || "", img_origem: f.origem || "", img_tipo: f.tipo, img_cena: cena.cena, img_busca: cena.busca, img_revisada: null });
  await salvar(a);
  anotar(a, "imagem refeita", motivo, f.credito);
  return true;
}

/* hash visual simples (média 16x16): duas fotos iguais ou quase iguais têm distância pequena */
async function hashVisual(caminho) {
  const px = await sharp(caminho).resize(16, 16, { fit: "fill" }).grayscale().raw().toBuffer();
  const m = px.reduce((s, v) => s + v, 0) / px.length;
  return [...px].map((v) => (v > m ? 1 : 0));
}
const distancia = (x, y) => x.reduce((s, b, i) => s + (b !== y[i] ? 1 : 0), 0);

const artigos = todas().sort((a, b) => new Date(a.criado_em) - new Date(b.criado_em)); // mais antigas primeiro
const editorias = new Set(EDITORIAS.map((e) => e.id));

/* 6) matérias repetidas: compara cada uma com as anteriores dos 21 dias anteriores */
if (ia) {
  for (let i = 1; i < artigos.length; i++) {
    const a = artigos[i];
    if (a.revisao_dup) continue; // já conferida
    const t = new Date(a.criado_em).getTime();
    const antes = artigos.slice(0, i).filter((x) => t - new Date(x.criado_em).getTime() < 21 * 864e5);
    let igual = null;
    try { igual = await ia.mesmoFato(a, antes.slice(-40)); } catch (e) { console.log("checagem de repetição indisponível:", e.message.slice(0, 80)); break; }
    if (igual && a.origem !== "link") {
      await remover(a.id);
      anotar(a, "matéria repetida", `mesmo fato de "${igual.title_pt}"`, "despublicada");
      artigos.splice(i, 1); i--;
      continue;
    }
    if (igual) anotar(a, "possível repetição", `parece o mesmo fato de "${igual.title_pt}" (publicada por link: mantida)`);
    a.revisao_dup = true; await salvar(a);
  }
}

const hashes = [];
for (const a of artigos) {
  /* 5) texto */
  const corpo = (a.body_pt || []).join(" ");
  const acentos = (corpo.match(/[áàâãéêíóôõúç]/gi) || []).length;
  if (corpo.length > 400 && acentos < corpo.length / 120) anotar(a, "texto", "português com poucos acentos");
  for (const campo of ["title_pt", "title_en", "excerpt_pt", "excerpt_en"]) {
    if (/[—–]/.test(a[campo] || "")) { a[campo] = a[campo].replace(/\s*[—–]\s*/g, ", "); anotar(a, "texto", `travessão em ${campo}`, "trocado por vírgula"); await salvar(a); }
  }
  if ((a.body_pt || []).some((p) => /[—–]/.test(p))) {
    a.body_pt = a.body_pt.map((p) => p.replace(/\s*[—–]\s*/g, ", ")); a.body_en = (a.body_en || []).map((p) => p.replace(/\s*[—–]\s*/g, ", "));
    anotar(a, "texto", "travessão no corpo", "trocado por vírgula"); await salvar(a);
  }
  if ((a.title_pt || "").length > 110) anotar(a, "SEO", `título longo (${a.title_pt.length} caracteres)`);
  if ((a.excerpt_pt || "").length < 90 || (a.excerpt_pt || "").length > 220) anotar(a, "SEO", `resumo fora do tamanho ideal (${(a.excerpt_pt || "").length})`);
  if (!editorias.has(a.editoria)) { anotar(a, "editoria", `editoria inválida "${a.editoria}"`, "movida para mercado"); a.editoria = "mercado"; await salvar(a); }
  if ((a.body_pt || []).length < 3) anotar(a, "texto", "matéria curta (menos de 3 parágrafos)");

  /* 1) foto e miniatura */
  const principal = a.img ? join(PUB, a.img) : null;
  if (!principal || !existsSync(principal)) {
    await refazerImagem(a, "matéria sem foto");
    continue;
  }
  const mini = principal.replace(/\.jpg$/, "-t.jpg");
  const nova = await sharp(principal).resize(240, 240, { fit: "cover", position: "attention" }).jpeg({ quality: 72 }).toBuffer();
  if (!existsSync(mini) || Buffer.compare(readFileSync(mini), nova) !== 0) {
    writeFileSync(mini, nova);
    if (existsSync(mini)) anotar(a, "miniatura", "miniatura refeita a partir da foto principal");
  }

  /* 4) crédito */
  if (!a.img_credito) anotar(a, "crédito", "foto sem crédito");
  if (a.img_tipo === "ia" && !/IA/.test(a.img_credito || "")) { a.img_credito = "Imagem ilustrativa gerada por IA"; await salvar(a); anotar(a, "crédito", "imagem de IA sem aviso", "aviso incluído"); }

  /* 2) foto repetida */
  try {
    const h = await hashVisual(principal);
    const igual = hashes.find((x) => distancia(x.h, h) <= 12);
    if (igual) { anotar(a, "foto repetida", `mesma foto de "${igual.titulo}"`); await refazerImagem(a, "foto repetida"); }
    else hashes.push({ h, titulo: a.title_pt });
  } catch {}

  /* 3) foto x matéria (só confere de novo quando a foto mudou) */
  if (ia && a.img_revisada !== a.img + ":" + (a.img_credito || "")) {
    try {
      const { avaliarImagens } = ia;
      const b = await sharp(join(PUB, a.img)).resize(512, 288, { fit: "cover" }).jpeg({ quality: 70 }).toBuffer();
      const daFonte = ["fonte", "divulgacao"].includes(a.img_tipo);
      const [nota] = await avaliarImagens({ titulo: a.title_en, cena: a.img_cena || a.excerpt_en }, [b], { fonte: daFonte });
      const minimo = daFonte ? 2 : 5;
      if (nota < minimo) { anotar(a, "foto sem relação", `nota ${nota}`); await refazerImagem(a, `foto com nota ${nota}`); }
      else { a.img_revisada = a.img + ":" + (a.img_credito || ""); await salvar(a); }
    } catch (e) { console.log("checagem da foto indisponível:", e.message.slice(0, 80)); }
  }
}

writeFileSync("content/revisao.json", JSON.stringify({ em: new Date().toISOString(), materias: artigos.length, achados }, null, 1) + "\n");
const linhas = achados.map((x) => `- **${x.tipo}**: [${x.titulo}](${SITE_PUBLICO}/materia/${x.id}). ${x.detalhe}${x.acao ? ". Ação: " + x.acao : ""}`);
resumoActions(`### Revisão de ${artigos.length} matérias\n${linhas.length ? linhas.join("\n") : "Nada a corrigir."}`);
