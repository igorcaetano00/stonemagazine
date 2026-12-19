/* Refaz a imagem das matérias lendo o texto de cada uma:
   a IA descreve a cena que ilustra o fato, e a imagem vem do Pexels (se houver chave e a IA aprovar)
   ou é gerada a partir dessa cena e conferida pela IA.
   Uso: node scripts/refazer-fotos.mjs [todas | id1 id2 ...] */
import { todas, salvar } from "../lib/store.mjs";
import { obterImagem } from "../lib/imagens.mjs";
import { descreverCena } from "../lib/ia.mjs";
import { lerPagina } from "../lib/extrair.mjs";
import { resumoActions, SITE_PUBLICO } from "./resumo.mjs";
/* "id=https://..." usa a foto indicada pelo editor para aquela matéria */
const forcadas = Object.fromEntries(process.argv.slice(2).filter((x) => x.includes("=http")).map((x) => [x.slice(0, x.indexOf("=")), x.slice(x.indexOf("=") + 1)]));
const alvo = process.argv.slice(2).map((x) => (x.includes("=http") ? x.slice(0, x.indexOf("=")) : x));
const linhas = [];
for (const a of todas()) {
  if (!(alvo.includes("todas") || alvo.some((x) => a.id.startsWith(x)))) continue;
  if (alvo.includes("todas") && ["fonte", "divulgacao"].includes(a.img_tipo)) continue; // já está com a foto original
  let cena = {};
  try { cena = await descreverCena({ titulo: a.title_en, resumo: a.excerpt_en, corpo: (a.body_en || []).join("\n") }); }
  catch (e) { console.log(a.id, "sem descrição de cena:", e.message); if (!forcadas[a.id]) { if (e.esgotado) break; continue; } }
  console.log(`\n${a.id}\n  cena: ${cena.cena}`);
  let fonte = null;
  if (forcadas[a.id]) fonte = { url: a.fonte?.url || forcadas[a.id], nome: a.fonte?.nome, imagem: forcadas[a.id], forcada: true };
  else if (a.fonte?.url) { try { const p = await lerPagina(a.fonte.url); fonte = { url: p.url, nome: a.fonte.nome || p.siteNome, imagem: p.imagem }; } catch { fonte = null; } }
  const f = await obterImagem({ id: a.id, editoria: a.editoria, busca: cena.busca, descricao: cena.cena, titulo: a.title_en, fonte });
  if (f) {
    Object.assign(a, { img: f.img, img_credito: f.credito, img_licenca: f.licenca || "", img_origem: f.origem || "", img_tipo: f.tipo, img_busca: cena.busca, img_cena: cena.cena });
    await salvar(a);
  }
  linhas.push(`- [${a.title_pt}](${SITE_PUBLICO}/materia/${a.id}): ${f ? (f.tipo === "ia" ? "imagem gerada a partir da matéria" : f.credito) : "mantida"}`);
}
resumoActions("### Imagens refeitas a partir do texto\n" + linhas.join("\n"));
