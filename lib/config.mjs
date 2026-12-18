/* =========================================================
   Stone Magazine · configuração central
   ========================================================= */

export const SITE = {
  nome: "Stone Magazine",
  url: "https://stonemagazine.com.br",
  descricao_pt: "Notícias, mercado e inteligência do setor de rochas naturais, arquitetura e construção no Brasil e nos Estados Unidos.",
  descricao_en: "News, market and intelligence for the natural stone, architecture and construction sector in Brazil and the United States.",
  claim_pt: "Inteligência do setor de rochas naturais, arquitetura e construção. Brasil e Estados Unidos.",
  claim_en: "Intelligence for the natural stone, architecture and construction sector. Brazil and the United States.",
  autor: "Redação Stone Magazine",
};

export function siteUrl() {
  return (process.env.SITE_URL || SITE.url).replace(/\/$/, "");
}

export const EDITORIAS = [
  { id: "mercado", pt: "Mercado", en: "Market",
    desc_pt: "Preços, demanda, câmbio e movimentos do mercado de rochas naturais no Brasil e nos EUA.",
    desc_en: "Prices, demand, currency and market moves in natural stone across Brazil and the US." },
  { id: "arquitetura", pt: "Arquitetura & Design", en: "Architecture & Design",
    desc_pt: "Projetos, tendências e especificação de pedra natural na arquitetura e no design de interiores.",
    desc_en: "Projects, trends and natural stone specification in architecture and interior design." },
  { id: "exportacao", pt: "Exportação BR→US", en: "Exports BR→US",
    desc_pt: "Comércio exterior de rochas ornamentais, logística, portos e o eixo Brasil e Estados Unidos.",
    desc_en: "Ornamental stone trade, logistics, ports and the Brazil to United States corridor." },
  { id: "construcao", pt: "Construção", en: "Construction",
    desc_pt: "Rochas naturais na construção civil: fachadas, pisos, revestimentos, obras, normas técnicas e especificação.",
    desc_en: "Natural stone in construction: facades, flooring, cladding, projects, technical standards and specification." },
  { id: "tecnologia", pt: "Tecnologia & Máquinas", en: "Tech & Machinery",
    desc_pt: "Equipamentos, insumos, processos e inovação no beneficiamento de rochas.",
    desc_en: "Equipment, supplies, processes and innovation in stone processing." },
  { id: "feiras", pt: "Feiras & Eventos", en: "Trade Shows",
    desc_pt: "Cobertura e agenda das principais feiras do setor de rochas e revestimentos.",
    desc_en: "Coverage and calendar of the main stone and surfaces trade shows." },
];

/* Agenda de feiras e eventos: content/eventos.json (datas conferidas nos sites oficiais). */
import { readFileSync as _lerAgenda } from "node:fs";
export const AGENDA = (() => { try { return JSON.parse(_lerAgenda(new URL("../content/eventos.json", import.meta.url), "utf8")); } catch { return { eventos: [] }; } })();
export const EVENTS = AGENDA.eventos.map((e) => ({ ...e, pt: e.nome, en: e.nome_en || e.nome }));
export const SETORES_EVENTO = {
  rochas: { pt: "Rochas naturais", en: "Natural stone" },
  construcao: { pt: "Construção", en: "Construction" },
  revestimentos: { pt: "Revestimentos", en: "Surfaces & tile" },
  arquitetura: { pt: "Arquitetura e design", en: "Architecture & design" },
  "cozinha-banho": { pt: "Cozinha e banho", en: "Kitchen & bath" },
};
export const REGIOES_EVENTO = {
  brasil: { pt: "Brasil", en: "Brazil" }, eua: { pt: "EUA", en: "USA" }, europa: { pt: "Europa", en: "Europe" },
  china: { pt: "China", en: "China" }, "oriente-medio": { pt: "Oriente Médio", en: "Middle East" },
};

/* Palavras que indicam pauta do setor (pré-filtro barato, sem IA) */
export const KEYWORDS = [
  "rocha", "rochas ornamentais", "pedra natural", "mármore", "marmore", "granito", "quartzito",
  "travertino", "ardósia", "ardosia", "marmoraria", "serraria", "chapa de", "abirochas", "sindirochas",
  "cachoeiro", "vitória stone", "marmomac", "natural stone", "marble", "granite", "quartzite",
  "travertine", "slate", "limestone", "countertop", "fabricator", "stone industry", "stonexpo",
  "coverings 2027", "coverings show", "coverings expo", "natural stone institute", "stone slab", "slabs", "quarry", "quarries", "pedreira",
  "centrorochas", "fachada de pedra", "revestimento de pedra", "stone cladding", "stone facade", "construção civil", "dimension stone", "pedras naturais", "pedras ornamentais", "setor de rochas", "stone fair", "stone expo", "tise", "engineered stone",
  "piedra natural", "mármol", "marmol", "cuarcita", "pietra naturale", "marmo", "lapideo", "naturstein", "marmor", "granit",
  "cosentino", "silestone", "dekton", "levantina", "caesarstone", "polycor", "sílice", "silice",
  "stone fabrication", "stone fabricators", "stone imports", "stone exports", "quartz countertops", "bancada de pedra", "silicose",
];

/* Fontes que o robô vasculha. Falhas individuais são ignoradas. */
const LOCAIS = { pt: "hl=pt-BR&gl=BR&ceid=BR:pt-419", en: "hl=en-US&gl=US&ceid=US:en", es: "hl=es&gl=ES&ceid=ES:es", it: "hl=it&gl=IT&ceid=IT:it", de: "hl=de&gl=DE&ceid=DE:de", uk: "hl=en-GB&gl=GB&ceid=GB:en" };
const gnews = (q, lang) => ({ tipo: "gnews", url: `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:7d")}&${LOCAIS[lang] || LOCAIS.en}` });
const bing = (q, mkt) => ({ tipo: "bing", url: `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&mkt=${mkt}` });

export const FEEDS = [
  bing("rochas ornamentais", "pt-BR"),
  bing("mármore granito quartzito", "pt-BR"),
  bing("setor de rochas Espírito Santo", "pt-BR"),
  bing("natural stone industry", "en-US"),
  bing("quartzite granite countertops", "en-US"),
  bing("marble granite imports", "en-US"),
  gnews("rochas ornamentais", "pt"),
  gnews("quartzito OR granito exportação", "pt"),
  gnews("\"natural stone\" industry", "en"),
  gnews("quartzite OR \"granite slabs\"", "en"),
  // Europa e EUA
  gnews("\"piedra natural\" OR mármol OR granito sector", "es"),
  gnews("\"pietra naturale\" OR marmo OR granito settore lapideo", "it"),
  gnews("Naturstein OR Marmor OR Granit Branche", "de"),
  gnews("\"natural stone\" OR marble OR granite industry", "uk"),
  gnews("Cosentino OR Levantina OR Caesarstone OR Polycor", "en"),
  { tipo: "rss", url: "https://www.focuspiedra.com/feed/", setorial: true },
  { tipo: "rss", url: "https://www.stone-ideas.com/feed/", setorial: true },
  { tipo: "rss", url: "https://esbrasil.com.br/feed/" },
  { tipo: "rss", url: "https://www.stoneworld.com/rss", setorial: true },
  // mercado de construção e reforma nos EUA (demanda que puxa a exportação brasileira)
  { tipo: "rss", url: "https://www.constructiondive.com/feeds/news/", eua: true },
  { tipo: "rss", url: "https://www.qualifiedremodeler.com/rss", eua: true },
  gnews("site:enr.com construction market OR tariffs OR materials", "en"),
  gnews("site:bdcnetwork.com stone OR countertop OR surfaces OR tile", "en"),
  { tipo: "rss", url: "https://www.dezeen.com/feed/" },
  { tipo: "rss", url: "https://www.archdaily.com/feed" },
];

export const ROBO = {
  limite_dia: 5,          /* matérias por dia publicadas pelo robô */
  tentativas_por_rodada: 4,
  nota_minima: 6,         /* 0 a 10, relevância para o setor */
  idade_max_horas: 96,
};

export const GRADS = {
  mercado: ["#2C4A66", "#122334"],
  arquitetura: ["#6E7C8A", "#333E49"],
  exportacao: ["#9A5A2E", "#43290F"],
  tecnologia: ["#3C4F60", "#1B2733"],
  feiras: ["#2F5D52", "#12251F"],
};
