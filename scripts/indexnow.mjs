/* Avisa Bing/Yandex (IndexNow) sobre matérias novas ou removidas no último commit */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
const host = "stonemagazine.com.br";
const key = readFileSync(".github/indexnow-key", "utf8").trim();
let arquivos = [];
try { arquivos = execSync("git diff --name-only HEAD~1 HEAD -- content/materias", { encoding: "utf8" }).split("\n").filter((f) => f.endsWith(".json")); } catch {}
const ids = arquivos.map((f) => f.split("/").pop().replace(".json", ""));
if (!ids.length) { console.log("IndexNow: nada novo"); process.exit(0); }
const urlList = ids.flatMap((id) => [`https://${host}/materia/${id}`, `https://${host}/en/materia/${id}`]).concat([`https://${host}/`, `https://${host}/en/`]);
const r = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST", headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host, key, keyLocation: `https://${host}/${key}.txt`, urlList }),
}).catch((e) => ({ status: "erro " + e.message }));
console.log("IndexNow:", r.status, urlList.length, "URLs");
