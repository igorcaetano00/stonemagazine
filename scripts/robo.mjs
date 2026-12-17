/* Robô de pauta: uma rodada (publica no máximo 1 matéria) */
import { rodarRobo } from "../lib/pipeline.mjs";
import { logRobo } from "../lib/store.mjs";
import { resumoActions, SITE_PUBLICO } from "./resumo.mjs";

try {
  const r = await rodarRobo({ manual: process.env.GITHUB_EVENT_NAME === "workflow_dispatch" });
  if (r.publicado) resumoActions(`### Robô publicou\n**${r.artigo.title_pt}**\n\n${SITE_PUBLICO}/materia/${r.artigo.id}`);
  else resumoActions(`### Robô não publicou nesta rodada\nMotivo: ${r.motivo}${r.tentativas?.length ? "\n\nPautas descartadas:\n" + r.tentativas.map((t) => "- " + t).join("\n") : ""}`);
} catch (e) {
  await logRobo({ resultado: "erro", detalhe: e.message });
  resumoActions(`### Erro no robô\n${e.message}`);
  process.exit(1);
}
