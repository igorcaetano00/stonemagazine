/* Troca as fotos das matérias por fotos do Pexels (quando a chave PEXELS_API_KEY existe).
   Uso: node scripts/refazer-fotos.mjs [todas | id1 id2 ...]
   "todas" refaz as fotos que não vieram do Pexels. Se o Pexels não achar nada, a foto atual fica. */
import { todas, salvar } from "../lib/store.mjs";
import { TEMA_EDITORIA } from "../lib/imagens.mjs";
import sharp from "sharp";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { resumoActions } from "./resumo.mjs";
const key = process.env.PEXELS_API_KEY;
if (!key) { resumoActions("### Fotos\nSem a chave PEXELS_API_KEY nos segredos do GitHub. Nada foi alterado."); process.exit(0); }
const alvo = process.argv.slice(2);
const usadasArq = "content/imagens-usadas.json";
const usadas = new Set((() => { try { return JSON.parse(readFileSync(usadasArq, "utf8")); } catch { return []; } })());
async function pexels(q) {
  const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&orientation=landscape&per_page=20`, { headers: { Authorization: key } });
  if (!r.ok) { console.log("pexels", r.status, q); return []; }
  return (await r.json()).photos || [];
}
const linhas = [];
for (const a of todas()) {
  const refazer = alvo.includes("todas") ? !/Pexels/.test(a.img_credito || "") : alvo.some((x) => a.id.startsWith(x));
  if (!refazer) continue;
  const temas = [...(TEMA_EDITORIA[a.editoria] || TEMA_EDITORIA.mercado)].sort(() => Math.random() - 0.5);
  let feito = null;
  for (const q of [a.img_busca, ...temas].filter(Boolean)) {
    for (const p of await pexels(q)) {
      if (usadas.has("pexels:" + p.id)) continue;
      try {
        const b = Buffer.from(await (await fetch(p.src.large2x || p.src.original)).arrayBuffer());
        mkdirSync("public/assets/fotos", { recursive: true });
        const out = await sharp(b).rotate().resize(1200, 675, { fit: "cover", position: "attention" }).jpeg({ quality: 78, progressive: true, mozjpeg: true }).toBuffer();
        writeFileSync(`public/assets/fotos/${a.id}.jpg`, out);
        writeFileSync(`public/assets/fotos/${a.id}-t.jpg`, await sharp(out).resize(240, 240, { fit: "cover", position: "attention" }).jpeg({ quality: 72 }).toBuffer());
        usadas.add("pexels:" + p.id);
        Object.assign(a, { img: `/assets/fotos/${a.id}.jpg`, img_credito: `Foto: ${p.photographer} / Pexels`, img_licenca: "Licença Pexels", img_origem: p.url, img_tipo: "banco" });
        await salvar(a); feito = q; break;
      } catch (e) { console.log("falhou", e.message); }
    }
    if (feito) break;
  }
  linhas.push(`- ${a.title_pt}: ${feito ? "nova foto (" + feito + ")" : "mantida"}`);
  console.log(a.id, feito || "mantida");
}
writeFileSync(usadasArq, JSON.stringify([...usadas].slice(-5000), null, 2) + "\n");
resumoActions("### Fotos refeitas com Pexels\n" + linhas.join("\n"));
