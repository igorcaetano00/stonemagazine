/* Tira uma matéria do site: node scripts/despublicar.mjs <id ou link da matéria> */
import { remover } from "../lib/store.mjs";
import { resumoActions } from "./resumo.mjs";

const entrada = (process.argv[2] || "").trim();
const id = entrada.replace(/[?#].*$/, "").replace(/\/$/, "").split("/").pop();
const ok = await remover(id);
resumoActions(ok ? `### Despublicado\nA matéria \`${id}\` saiu do site. Atualiza em 1 a 2 minutos.` : `### Não encontrado\nNenhuma matéria com o endereço \`${id}\`.`);
if (!ok) process.exit(1);
