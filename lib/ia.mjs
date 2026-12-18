/* Redação automática. Motor padrão: Gemini no nível gratuito (chave própria,
   custo zero). Alternativa: Claude, se STONE_IA=claude. */
import { GoogleGenAI, Type } from "@google/genai";
import Anthropic from "@anthropic-ai/sdk";
import { EDITORIAS } from "./config.mjs";

const env = (k) => process.env[k];

const IDS = EDITORIAS.map((e) => e.id);

const REGRAS = `Você é o editor-chefe da Stone Magazine (stonemagazine.com.br), portal bilíngue de notícias e inteligência do setor de rochas naturais, arquitetura e construção, com foco no Brasil e nos Estados Unidos. Seu leitor é exportador, serraria, marmoraria, arquiteto, construtora e comprador americano.

Sua tarefa: a partir do TEXTO-FONTE, escrever uma matéria ORIGINAL da Stone Magazine sobre o mesmo fato.

REGRAS INEGOCIÁVEIS
1. Use somente fatos, números, nomes e datas que estão no texto-fonte. Nunca invente dado, declaração, empresa ou número. Se algo não está na fonte, não escreva.
2. Escreva com suas próprias palavras. Não reproduza frases da fonte nem siga a mesma ordem de parágrafos. No máximo UMA citação literal curta (menos de 15 palavras), entre aspas e atribuída a quem disse.
3. Português do Brasil com acentuação e ortografia corretas em todo o texto (á, é, ç, ã, õ etc.). Texto sem acentos é inaceitável. Tom de publicação especializada B2B: claro, direto, sóbrio, sem clichês, sem adjetivos vazios, sem tom de blog, sem sensacionalismo. Não use travessões em nenhum texto.
4. Estrutura: o primeiro parágrafo responde o quê, quem, onde e quando. Depois contexto e detalhes. O último parágrafo explica por que o fato importa para o setor de rochas no Brasil e/ou nos EUA, sem especular além do que a fonte permite.
5. Corpo com 4 a 6 parágrafos curtos (2 a 4 frases cada).
6. SEO: título de 55 a 75 caracteres, com a palavra-chave principal no início, informativo e sem clickbait. Linha fina (excerpt) de 140 a 160 caracteres, que funciona como descrição no Google.
7. Versão em inglês americano natural e equivalente, escrita para o leitor dos EUA (não tradução literal engessada).
8. Slug em português, minúsculas, sem acentos, palavras separadas por hífen, até 70 caracteres.
9. Escolha a editoria: mercado, arquitetura, exportacao, tecnologia ou feiras.
10. Imagem: em "busca_imagem_en" escreva de 2 a 4 palavras em inglês para buscar uma foto real e genérica em banco de imagens que represente o tema (ex.: "granite quarry blocks", "marble kitchen interior", "container ship port", "stone cutting machine"). Nunca nomes de pessoas ou marcas. Em "descricao_imagem", uma frase descrevendo a cena ideal da foto.
11. Avalie a relevância para o setor de rochas naturais, revestimentos, arquitetura com pedra ou construção ligada à pedra: nota de 0 a 10. Notícia que só cita "granito" ou "mármore" de passagem (ex.: anúncio de imóvel, crime, esporte) recebe nota baixa e relevante=false.`;

const CAMPOS = {
  relevante: "boolean", nota: "integer", motivo: "string", editoria: "string", slug: "string",
  title_pt: "string", title_en: "string", excerpt_pt: "string", excerpt_en: "string",
  body_pt: "array", body_en: "array", palavras_chave: "array",
  busca_imagem_en: "string", descricao_imagem: "string",
};

function schemaGemini() {
  const props = {};
  for (const [k, t] of Object.entries(CAMPOS)) {
    if (t === "array") props[k] = { type: Type.ARRAY, items: { type: Type.STRING } };
    else if (k === "editoria") props[k] = { type: Type.STRING, enum: IDS };
    else props[k] = { type: t === "boolean" ? Type.BOOLEAN : t === "integer" ? Type.INTEGER : Type.STRING };
  }
  return { type: Type.OBJECT, properties: props, required: Object.keys(CAMPOS), propertyOrdering: Object.keys(CAMPOS) };
}

function schemaJSON() {
  const props = {};
  for (const [k, t] of Object.entries(CAMPOS)) {
    if (t === "array") props[k] = { type: "array", items: { type: "string" } };
    else if (k === "editoria") props[k] = { type: "string", enum: IDS };
    else props[k] = { type: t };
  }
  return { type: "object", properties: props, required: Object.keys(CAMPOS) };
}

/* Escolhe o modelo Gemini "flash" disponível na conta (nível gratuito). */
let modeloCache = null;
async function escolherModelo(ai, forcarLista = false, evitar = null) {
  if (modeloCache) return modeloCache;
  const pedido = env("STONE_GEMINI_MODEL");
  if (pedido && !forcarLista) return (modeloCache = pedido);
  if (!forcarLista) return (modeloCache = "gemini-flash-latest");
  const nomes = [];
  const pager = await ai.models.list({ config: { pageSize: 100 } });
  for await (const m of pager) {
    const acoes = m.supportedActions || m.supportedGenerationMethods || [];
    if (acoes.includes("generateContent")) nomes.push(String(m.name).replace(/^models\//, ""));
  }
  const flash = nomes.filter((n) => /flash/.test(n) && !/image|tts|audio|live|thinking|exp|preview/.test(n) && n !== evitar);
  const lista = flash.sort((a, b) => (/lite/.test(a) - /lite/.test(b)) || b.localeCompare(a, undefined, { numeric: true }));
  if (!lista.length) throw new Error("Nenhum modelo Gemini disponível para esta chave.");
  console.log("modelo Gemini escolhido:", lista[0]);
  return (modeloCache = lista[0]);
}

export function motorConfigurado() {
  if ((env("STONE_IA") || "").toLowerCase() === "claude") return "claude";
  return env("STONE_GEMINI_KEY") ? "gemini" : null;
}

export async function redigir({ texto, titulo, siteNome, url, editoriaSugerida, modoLink }) {
  const motor = motorConfigurado();
  if (!motor) throw new Error("Motor de IA não configurado. Cadastre o segredo STONE_GEMINI_KEY no GitHub (Settings > Secrets and variables > Actions), com a chave gratuita do Google AI Studio.");

  const pedido = `${modoLink ? "O editor escolheu este link manualmente: considere relevante=true e escreva a matéria, salvo se o conteúdo não tiver nenhuma relação com o setor.\n" : ""}${editoriaSugerida ? `Editoria indicada pelo editor: ${editoriaSugerida}.\n` : ""}
FONTE: ${siteNome}
LINK: ${url}
TÍTULO ORIGINAL: ${titulo}

TEXTO-FONTE:
"""
${texto}
"""`;

  let out;
  try {
  if (motor === "gemini") {
    const ai = new GoogleGenAI({
      apiKey: env("STONE_GEMINI_KEY"),
      httpOptions: { baseUrl: "https://generativelanguage.googleapis.com", apiVersion: "v1beta" },
    });
    const config = { systemInstruction: REGRAS, responseMimeType: "application/json", responseSchema: schemaGemini(), temperature: 0.4 };
    let modelo = await escolherModelo(ai);
    const temporario = (e) => /503|429|UNAVAILABLE|overloaded|RESOURCE_EXHAUSTED|high demand/i.test(String(e.message));
    const espera = (ms) => new Promise((res) => setTimeout(res, ms));
    let r, ultimo;
    for (let tentativa = 0; tentativa < 6 && !r; tentativa++) {
      try {
        r = await ai.models.generateContent({ model: modelo, contents: pedido, config });
      } catch (e) {
        ultimo = e;
        console.log(`  IA (${modelo}) tentativa ${tentativa + 1}: ${String(e.message).slice(0, 200)}`);
        if (/not found|NOT_FOUND|404/.test(String(e.message))) {
          modeloCache = null; modelo = await escolherModelo(ai, true, modelo);
        } else if (temporario(e)) {
          if (tentativa === 2) { modeloCache = null; modelo = await escolherModelo(ai, true, modelo); } // troca de modelo
          await espera([8000, 20000, 5000, 20000, 40000, 0][tentativa]);
        } else throw e;
      }
    }
    if (!r) throw ultimo;
    out = JSON.parse(r.text);
  } else {
    const client = new Anthropic();
    const r = await client.messages.create({
      model: env("STONE_CLAUDE_MODEL") || "claude-haiku-5-5",
      max_tokens: 4000,
      system: REGRAS,
      tools: [{ name: "publicar_materia", description: "Entrega a matéria pronta.", input_schema: schemaJSON() }],
      tool_choice: { type: "tool", name: "publicar_materia" },
      messages: [{ role: "user", content: pedido }],
    });
    out = r.content.find((c) => c.type === "tool_use")?.input;
  }
  } catch (e) {
    const erro = new Error("Falha na IA: " + String(e.message).slice(0, 300));
    erro.ia = true;
    throw erro;
  }
  return validar(out);
}

const semTravessao = (s) => String(s || "").replace(/\s*[—–]\s*/g, ", ").replace(/,\s*,/g, ",").trim();

function validar(o) {
  if (!o || typeof o !== "object") throw new Error("A IA não devolveu uma resposta válida.");
  const req = ["title_pt", "title_en", "excerpt_pt", "excerpt_en"];
  for (const k of req) if (!o[k] || typeof o[k] !== "string") throw new Error(`Resposta da IA sem o campo ${k}.`);
  for (const k of ["body_pt", "body_en"]) {
    if (!Array.isArray(o[k]) || o[k].filter(Boolean).length < 2) throw new Error(`Resposta da IA com corpo (${k}) incompleto.`);
  }
  const limpo = {
    relevante: !!o.relevante,
    nota: Number.isFinite(+o.nota) ? Math.max(0, Math.min(10, Math.round(+o.nota))) : 0,
    motivo: String(o.motivo || "").slice(0, 300),
    editoria: IDS.includes(o.editoria) ? o.editoria : "mercado",
    slug: slugify(o.slug || o.title_pt),
    palavras_chave: (o.palavras_chave || []).map(String).slice(0, 8),
    busca_imagem_en: String(o.busca_imagem_en || "").replace(/[^a-zA-Z0-9 ]/g, " ").trim().slice(0, 60),
    descricao_imagem: String(o.descricao_imagem || "").slice(0, 300),
  };
  for (const k of req) limpo[k] = semTravessao(o[k]);
  for (const k of ["body_pt", "body_en"]) limpo[k] = o[k].map(semTravessao).filter((p) => p.length > 20).slice(0, 8);
  const pt = limpo.body_pt.join(" ");
  if (pt.length > 400 && (pt.match(/[áàâãéêíóôõúç]/gi) || []).length < pt.length / 250) {
    throw new Error("Texto em português veio sem acentuação; matéria descartada para nova tentativa.");
  }
  return limpo;
}

export function slugify(s) {
  return String(s || "materia").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ").trim().replace(/[\s-]+/g, "-").slice(0, 70).replace(/-+$/, "") || "materia";
}
