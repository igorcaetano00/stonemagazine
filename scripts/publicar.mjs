/* Publica a partir de um link: node scripts/publicar.mjs <url> [editoria] */
import { publicarDeLink } from "../lib/pipeline.mjs";
import { resumoActions, SITE_PUBLICO } from "./resumo.mjs";

const url = (process.argv[2] || "").trim();
const editoria = (process.argv[3] || "").trim();
if (!/^https?:\/\//.test(url)) { resumoActions("### Não publicado\nLink inválido: cole o endereço completo, começando com https://"); process.exit(1); }

try {
  const r = await publicarDeLink(url, { editoria: editoria && editoria !== "automatica" ? editoria : null, origem: "link", modoLink: true });
  const a = r.artigo;
  resumoActions(`### Publicado\n**${a.title_pt}**\n\n- PT: ${SITE_PUBLICO}/materia/${a.id}\n- EN: ${SITE_PUBLICO}/en/materia/${a.id}\n- Fonte: ${a.fonte.nome}\n\nO site atualiza em 1 a 2 minutos.`);
} catch (e) {
  resumoActions(`### Não publicado\n${e.message}`);
  process.exit(1);
}
