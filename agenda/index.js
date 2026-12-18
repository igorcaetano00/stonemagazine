/* Despertador do robô da Stone Magazine.
   Segredo necessário: GITHUB_TOKEN (token do GitHub com permissão Actions: Read and write no repositório). */
const REPO = "igorcaetano00/stonemagazine";
async function disparar(env, arquivo, inputs = undefined) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${arquivo}/dispatches`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "stonemagazine-agenda",
      "content-type": "application/json",
    },
    body: JSON.stringify({ ref: "main", ...(inputs ? { inputs } : {}) }),
  });
  console.log(arquivo, r.status, r.ok ? "ok" : await r.text());
  return r.status;
}
export default {
  async scheduled(evento, env) {
    if (evento.cron === "40 8 * * *") {
      await disparar(env, "lote.yml", { quantidade: "5" });
      await disparar(env, "revisor.yml");
    } else {
      await disparar(env, "robo.yml");
    }
  },
  // teste manual: GET /?teste=1 dispara o robô uma vez
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.searchParams.get("teste") === env.CHAVE_TESTE && env.CHAVE_TESTE) return new Response("robo.yml: " + (await disparar(env, "robo.yml")));
    return new Response("Stone Magazine: despertador do robô ativo.");
  },
};
