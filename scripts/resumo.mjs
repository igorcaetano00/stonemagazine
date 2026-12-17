/* Escreve o resultado no resumo da execução do GitHub Actions (visível no celular) */
import { appendFileSync } from "node:fs";
export function resumoActions(md) {
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
}
export const SITE_PUBLICO = (process.env.SITE_URL || "https://stonemagazine.com.br").replace(/\/$/, "");
