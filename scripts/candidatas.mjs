/* Busca fotos candidatas no Wikimedia Commons por editoria e monta folhas de contato
   para curadoria manual. Saída: _arquivo/candidatas/<editoria>.json e .jpg */
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
const UA = "StoneMagazineBot/1.0 (https://stonemagazine.com.br; contato pelo site)";
const BUSCAS = {
  mercado: ["granite slabs", "marble slabs", "granite quarry", "marble quarry Carrara", "quartzite", "stone yard slabs"],
  arquitetura: ["marble interior", "marble staircase", "marble facade building", "marble kitchen countertop", "travertine building", "marble bathroom"],
  exportacao: ["container ship port", "container terminal cranes", "granite blocks quarry", "Port of Vitória", "shipping containers"],
  tecnologia: ["stone cutting machine", "granite cutting saw", "marble workshop", "waterjet cutting", "stonemason workshop", "CNC stone"],
  feiras: ["trade fair exhibition hall", "exhibition booth trade show", "convention center exhibition hall", "Marmomac", "Coverings tile show", "Fiera Verona"],
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const limpar = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
mkdirSync("_arquivo/candidatas", { recursive: true });
for (const [ed, qs] of Object.entries(BUSCAS)) {
  const lista = [], vistos = new Set();
  for (const q of qs) {
    await espera(3000);
    const p = new URLSearchParams({ action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: "15",
      gsrsearch: `${q} filetype:bitmap`, prop: "imageinfo", iiprop: "url|size|extmetadata|mime", iiurlwidth: "1280" });
    let j = null;
    for (let t = 0; t < 4 && !j; t++) {
      const r = await fetch("https://commons.wikimedia.org/w/api.php?" + p, { headers: { "user-agent": UA } });
      if (r.ok) j = await r.json(); else { console.log(ed, q, r.status); await espera(30000); }
    }
    for (const pg of Object.values(j?.query?.pages || {}).sort((a, b) => a.index - b.index)) {
      const ii = pg.imageinfo?.[0]; if (!ii || vistos.has(pg.pageid)) continue;
      const m = ii.extmetadata || {}; const lic = limpar(m.LicenseShortName?.value);
      if (ii.mime !== "image/jpeg" || ii.width < 1500 || ii.width < ii.height * 1.25 || /NC|non-?commercial|fair use/i.test(lic)) continue;
      vistos.add(pg.pageid);
      lista.push({ q, titulo: pg.title, url: ii.thumburl, origem: ii.descriptionurl, licenca: lic || "Licença livre",
        credito: `Foto: ${limpar(m.Artist?.value).slice(0, 80) || "autor desconhecido"} / Wikimedia Commons` });
    }
  }
  const sel = lista.slice(0, 32), S = 220, W = 8, tiles = [];
  for (const [i, o] of sel.entries()) {
    try {
      const b = Buffer.from(await (await fetch(o.url, { headers: { "user-agent": UA } })).arrayBuffer());
      o.ok = true;
      const t = await sharp(b).resize(S, S - 20, { fit: "cover" }).toBuffer();
      const label = Buffer.from(`<svg width="${S}" height="20"><rect width="${S}" height="20" fill="#fff"/><text x="4" y="15" font-size="14" font-family="sans-serif" fill="#c00">${i}</text></svg>`);
      tiles.push({ input: label, left: (i % W) * S, top: Math.floor(i / W) * S }, { input: t, left: (i % W) * S, top: Math.floor(i / W) * S + 20 });
    } catch (e) { o.ok = false; }
    await espera(500);
  }
  writeFileSync(`_arquivo/candidatas/${ed}.json`, JSON.stringify(sel, null, 1));
  if (tiles.length) await sharp({ create: { width: W * S, height: Math.ceil(sel.length / W) * S, channels: 3, background: "#fff" } })
    .composite(tiles).jpeg({ quality: 70 }).toFile(`_arquivo/candidatas/${ed}.jpg`);
  console.log(ed, sel.length, "candidatas");
}
