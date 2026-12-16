// Descarga de Wikidata (vía QLever) nombres populares por categoría.
// Lo usa construir-diccionario.mjs; el resultado se guarda en tools/fuente/wikidata.json.
//
// Popularidad = nº de Wikipedias que tienen artículo (sitelinks). Se exige menos
// popularidad a lo español para que salgan famosos, series, grupos y marcas de aquí.

const ENDPOINT = 'https://qlever.dev/api/wikidata';

const PREFIJOS = `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
`;

const ESPANA = 'wd:Q29';
const HISPANOS = 'wd:Q96 wd:Q414 wd:Q739 wd:Q298 wd:Q419 wd:Q717 wd:Q241 wd:Q77 wd:Q750 wd:Q736 wd:Q733 wd:Q786 wd:Q774 wd:Q811 wd:Q792 wd:Q783 wd:Q800 wd:Q804';

/** Consulta genérica: elementos de ciertas clases con un mínimo de sitelinks. */
function consulta({ clases, minimo, filtroExtra = '' }) {
  return `${PREFIJOS}
SELECT DISTINCT ?item ?label ?links WHERE {
  VALUES ?clase { ${clases} }
  ?item wdt:P31 ?clase .
  ?item wikibase:sitelinks ?links .
  FILTER(?links >= ${minimo})
  ${filtroExtra}
  ?item rdfs:label ?label . FILTER(LANG(?label) = "es")
}`;
}

const conPais = (prop, paises) => `?item wdt:${prop} ?pais . VALUES ?pais { ${paises} }`;

const PERSONAJES = 'wd:Q95074 wd:Q15632617 wd:Q15773347 wd:Q1114461 wd:Q3658341 wd:Q15711870 wd:Q1569167 wd:Q15773317 wd:Q4271324 wd:Q21070568 wd:Q80447738 wd:Q87576284';
const MARCAS = 'wd:Q431289 wd:Q167270 wd:Q4830453 wd:Q6881511 wd:Q891723 wd:Q786820 wd:Q18534 wd:Q1631129 wd:Q507619 wd:Q2001305 wd:Q35127 wd:Q1110794 wd:Q5154047 wd:Q46970';
const OBRAS = 'wd:Q11424 wd:Q5398426 wd:Q7889 wd:Q7058673 wd:Q63952888 wd:Q24856 wd:Q196600 wd:Q1259759 wd:Q21191270';
const GRUPOS = 'wd:Q215380 wd:Q5741069 wd:Q2088357';
const CLUBES = 'wd:Q476028 wd:Q13393265';

export const CONSULTAS = [
  // [categoría, consulta]
  ['famosos', consulta({ clases: 'wd:Q5', minimo: 50 })],
  ['famosos', consulta({ clases: 'wd:Q5', minimo: 16, filtroExtra: conPais('P27', ESPANA) })],
  ['famosos', consulta({ clases: 'wd:Q5', minimo: 28, filtroExtra: conPais('P27', HISPANOS) })],
  ['personajes', consulta({ clases: PERSONAJES, minimo: 8 })],
  ['marcas', consulta({ clases: MARCAS, minimo: 25 })],
  ['marcas', consulta({ clases: MARCAS, minimo: 6, filtroExtra: conPais('P17', ESPANA) })],
  ['cultura', consulta({ clases: OBRAS, minimo: 35 })],
  ['cultura', consulta({ clases: OBRAS, minimo: 6, filtroExtra: conPais('P495', ESPANA) })],
  ['cultura', consulta({ clases: GRUPOS, minimo: 30 })],
  ['cultura', consulta({ clases: GRUPOS, minimo: 6, filtroExtra: conPais('P495', ESPANA) })],
  ['cultura', consulta({ clases: CLUBES, minimo: 35 })],
  ['cultura', consulta({ clases: CLUBES, minimo: 12, filtroExtra: conPais('P17', ESPANA) })],
];

function parsearCSV(texto) {
  const filas = [];
  for (const linea of texto.split(/\r?\n/).slice(1)) {
    if (!linea) continue;
    // item,label,links  (label puede ir entre comillas)
    const m = linea.match(/^([^,]+),(?:"((?:[^"]|"")*)"|([^,]*)),(\d+)$/);
    if (!m) continue;
    filas.push({ id: m[1].split('/').pop(), label: (m[2] ?? m[3]).replace(/""/g, '"'), links: Number(m[4]) });
  }
  return filas;
}

export async function descargarWikidata() {
  const porId = new Map();
  for (const [categoria, q] of CONSULTAS) {
    const url = `${ENDPOINT}?query=${encodeURIComponent(q)}`;
    const r = await fetch(url, { headers: { Accept: 'text/csv', 'User-Agent': 'NumerinPalabrin/1.0' } });
    if (!r.ok) throw new Error(`Wikidata (${categoria}) respondió ${r.status}`);
    const filas = parsearCSV(await r.text());
    console.log(`  ${categoria}: ${filas.length}`);
    for (const f of filas) {
      const previo = porId.get(f.id);
      if (!previo || f.links > previo.links) porId.set(f.id, { ...f, categoria: previo?.categoria ?? categoria });
    }
  }
  return [...porId.values()];
}
