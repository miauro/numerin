// Construye el índice del diccionario que usa la web: data/d/<clave>.json
//
// Uso:   node tools/construir-diccionario.mjs
//
// Fuente: paquete npm "an-array-of-spanish-words" (licencia MIT, ~636 000 formas).
// Se descarga automáticamente la primera vez en tools/fuente/ (ignorado por git).
//
// Cada fichero data/d/<clave>.json contiene { "<código>": "pal1 pal2 ~pal3 ..." }
//   - <clave> = dos primeras cifras del código (o la única cifra si el código tiene 1).
//   - Las palabras vienen ordenadas de más sencilla a más compleja.
//   - "~" delante = probable forma verbal conjugada (la web puede ocultarlas).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codificar, normalizar } from '../js/codigo.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FUENTE_DIR = path.join(RAIZ, 'tools', 'fuente');
const FUENTE = path.join(FUENTE_DIR, 'an-array-of-spanish-words.json');
const URL_FUENTE = 'https://cdn.jsdelivr.net/npm/an-array-of-spanish-words@2.0.0/index.json';
const SALIDA = path.join(RAIZ, 'data', 'd');

// Lista de frecuencias (FrequencyWords, OpenSubtitles 2018, CC-BY-SA-4.0):
// sirve para ordenar por uso y para recuperar las tildes de las palabras comunes.
const FRECUENCIAS = path.join(FUENTE_DIR, 'es_50k.txt');
const URL_FRECUENCIAS = 'https://cdn.jsdelivr.net/gh/hermitdave/FrequencyWords@master/content/2018/es/es_50k.txt';

async function descargar(url, destino) {
  if (fs.existsSync(destino)) return;
  console.log(`Descargando ${url}…`);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`No se pudo descargar ${url}: ${r.status}`);
  fs.mkdirSync(FUENTE_DIR, { recursive: true });
  fs.writeFileSync(destino, await r.text());
}

async function cargarFuente() {
  await descargar(URL_FUENTE, FUENTE);
  return JSON.parse(fs.readFileSync(FUENTE, 'utf8'));
}

/** Map: palabra sin tildes -> [{ forma, rango }] (rango 1 = la más frecuente). */
async function cargarFrecuencias() {
  await descargar(URL_FRECUENCIAS, FRECUENCIAS);
  const mapa = new Map();
  const lineas = fs.readFileSync(FRECUENCIAS, 'utf8').split(/\r?\n/);
  lineas.forEach((linea, i) => {
    const forma = linea.split(' ')[0]?.toLowerCase();
    if (!forma || !/^[a-zñáéíóúü]+$/.test(forma)) return;
    const base = normalizar(forma);
    if (!mapa.has(base)) mapa.set(base, []);
    if (!mapa.get(base).some((x) => x.forma === forma)) mapa.get(base).push({ forma, rango: i + 1 });
  });
  return mapa;
}

// --- Detección heurística de formas verbales conjugadas ---------------------
// Solo terminaciones poco ambiguas (se evitan -o, -a, -as, -e, -es... que chocan
// con sustantivos). Una palabra se marca si raíz + infinitivo existe en la lista.
const SUF_AR = [
  'aba', 'abas', 'abamos', 'abais', 'aban',
  'aste', 'asteis', 'aron', 'amos', 'ais', 'ad',
  'ara', 'aras', 'aramos', 'arais', 'aran',
  'are', 'ares', 'aremos', 'areis', 'aren',
  'ase', 'ases', 'asemos', 'aseis', 'asen',
  'aria', 'arias', 'ariamos', 'ariais', 'arian',
  'emos', 'eis', 'ando',
];
const SUF_ER_IR = [
  'ia', 'ias', 'iamos', 'iais', 'ian',
  'iste', 'isteis', 'ieron', 'io',
  'iera', 'ieras', 'ieramos', 'ierais', 'ieran',
  'iere', 'ieres', 'ieremos', 'iereis', 'ieren',
  'iese', 'ieses', 'iesemos', 'ieseis', 'iesen',
  'amos', 'ais', 'iendo',
];
const SUF_ER = [
  ...SUF_ER_IR, 'emos', 'eis', 'ed',
  'era', 'eras', 'eramos', 'erais', 'eran',
  'ere', 'eres', 'eremos', 'ereis', 'eren',
  'eria', 'erias', 'eriamos', 'eriais', 'erian',
];
const SUF_IR = [
  ...SUF_ER_IR, 'imos', 'id',
  'ira', 'iras', 'iramos', 'irais', 'iran',
  'ire', 'ires', 'iremos', 'ireis', 'iren',
  'iria', 'irias', 'iriamos', 'iriais', 'irian',
];
const CLITICOS = /^(me|te|se|nos|os)?(lo|la|le|los|las|les)?$/;

function crearDetectorVerbal(conjunto) {
  const tablas = [['ar', SUF_AR], ['er', SUF_ER], ['ir', SUF_IR]];
  const infinitivos = new Set(
    [...conjunto].filter((w) => w.length >= 3 && /(ar|er|ir)$/.test(w)),
  );

  function esFormaSimple(w) {
    for (const [term, sufs] of tablas) {
      for (const suf of sufs) {
        if (w.length > suf.length + 1 && w.endsWith(suf)) {
          const raiz = w.slice(0, -suf.length);
          if (infinitivos.has(raiz + term) && raiz + term !== w) return true;
        }
      }
    }
    return false;
  }

  return function esConjugada(w) {
    if (infinitivos.has(w)) return false;
    if (esFormaSimple(w)) return true;
    // infinitivo o gerundio + pronombres enclíticos: cantarlo, diciendoselo...
    for (let i = w.length - 2; i >= 3; i--) {
      const base = w.slice(0, i);
      const resto = w.slice(i);
      if (!CLITICOS.test(resto)) continue;
      if (infinitivos.has(base)) return true;
      if (/(ando|iendo)$/.test(base) && esFormaSimple(base)) return true;
    }
    return false;
  };
}

// --- Construcción -----------------------------------------------------------
const palabras = (await cargarFuente())
  .map((w) => w.trim().toLowerCase())
  .filter((w) => /^[a-zñáéíóúü]+$/.test(w));
const conjunto = new Set(palabras.map(normalizar));
const esConjugada = crearDetectorVerbal(conjunto);
const frecuencias = await cargarFrecuencias();

// Orden: primero las palabras usadas (por frecuencia), luego el resto por longitud.
// Las formas conjugadas siempre al final.
const porCodigo = new Map();
let total = 0;
let conjugadas = 0;
for (const base of conjunto) {
  const cod = codificar(base);
  if (!cod) continue; // palabras sin consonantes con valor ("a", "hoy"...)
  const conj = esConjugada(base);
  const plural = base.endsWith('s') && (conjunto.has(base.slice(0, -1)) || (base.endsWith('es') && conjunto.has(base.slice(0, -2))));
  // Variantes con tilde conocidas ("esta", "está"); si no hay, la forma sin tilde.
  let variantes = frecuencias.get(base) ?? [{ forma: base, rango: 0 }];
  // Descarta la forma sin tilde si es mucho menos usada que la acentuada
  // ("medico" frente a "médico"), pero conserva pares reales ("esta"/"está").
  const acentuadas = variantes.filter((v) => v.forma !== base);
  if (acentuadas.length) {
    const mejor = Math.min(...acentuadas.map((v) => v.rango));
    variantes = variantes.filter((v) => v.forma !== base || v.rango < mejor * 3);
  }
  for (const { forma, rango } of variantes) {
    const puntos = (conj ? 1e7 : 0) + (rango > 0 ? rango : 1e6 + base.length * 10 + (plural ? 20 : 0));
    if (!porCodigo.has(cod)) porCodigo.set(cod, []);
    porCodigo.get(cod).push({ w: forma, conj, puntos });
    total++;
    if (conj) conjugadas++;
  }
}

const ficheros = new Map();
for (const [cod, lista] of porCodigo) {
  lista.sort((a, b) => a.puntos - b.puntos || a.w.localeCompare(b.w, 'es'));
  const clave = cod.length === 1 ? cod : cod.slice(0, 2);
  if (!ficheros.has(clave)) ficheros.set(clave, {});
  ficheros.get(clave)[cod] = lista.map((x) => (x.conj ? '~' : '') + x.w).join(' ');
}

fs.rmSync(SALIDA, { recursive: true, force: true });
fs.mkdirSync(SALIDA, { recursive: true });
for (const [clave, obj] of ficheros) {
  fs.writeFileSync(path.join(SALIDA, `${clave}.json`), JSON.stringify(obj));
}
console.log(`Palabras indexadas: ${total} (formas conjugadas marcadas: ${conjugadas})`);
console.log(`Códigos distintos: ${porCodigo.size} · ficheros: ${ficheros.size}`);

// ===========================================================================
// Extras: jerga, tacos, marcas, famosos, personajes y cultura pop
// (listas propias de listas/*.txt + nombres populares de Wikidata)
// Salida: data/x/<clave>.json  { "<código>": [[texto, categoría, nombreCompleto?], ...] }

const CATEGORIAS = { jerga: 'j', tacos: 't', marcas: 'm', famosos: 'f', personajes: 'p', cultura: 'c' };
const CON_CORTA_AUTO = new Set(['famosos', 'personajes']);
const SALIDA_X = path.join(RAIZ, 'data', 'x');
const WIKIDATA = path.join(FUENTE_DIR, 'wikidata.json');

/** «Lionel Messi» → «Messi». null si no procede. */
function formaCortaAuto(texto) {
  const pal = texto.split(/\s+/);
  if (pal.length < 2 || / y /i.test(texto)) return null;
  const ultima = pal[pal.length - 1];
  if (ultima.length < 3) return null;
  if (!/^[A-ZÁÉÍÓÚÑÜ][\p{L}'-]*$/u.test(ultima)) return null;
  if (/^[IVXLCDM]+$/.test(ultima)) return null; // Felipe II, Juan XXIII
  return ultima;
}

// Solo letras que se reducen a a–z o ñ (fuera ß, ø, ł… que el código no contempla)
const valida = (t) => /^[a-zñ][a-zñ\s'.&!¡?¿/-]*$/.test(normalizar(t).replace(/ç/g, 'c')) && codificar(t) !== '';

const extras = new Map(); // "cat|texto" -> { texto, cat, completo, peso }
function anadirExtra(texto, cat, peso, completo = null) {
  texto = texto.trim();
  if (!valida(texto)) return;
  const k = `${cat}|${texto.toLowerCase()}`;
  const previo = extras.get(k);
  // Gana la entrada completa sobre la forma corta, y luego la más popular
  if (previo && (previo.completo === null && completo !== null || previo.peso >= peso)) return;
  extras.set(k, { texto, cat, completo, peso });
}

// 1) Wikidata
async function cargarWikidata() {
  if (!fs.existsSync(WIKIDATA)) {
    console.log('Descargando nombres de Wikidata…');
    const { descargarWikidata } = await import('./wikidata.mjs');
    fs.mkdirSync(FUENTE_DIR, { recursive: true });
    fs.writeFileSync(WIKIDATA, JSON.stringify(await descargarWikidata()));
  }
  return JSON.parse(fs.readFileSync(WIKIDATA, 'utf8'));
}

function limpiarEtiqueta(label) {
  let t = label
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/,?\s+(Inc|S\.?A|S\.?L|Ltd|LLC|Corporation|Company|Group|Holdings)\.?$/i, '')
    .replace(/\.com$/i, '')
    .trim();
  if (t.includes(':')) t = t.split(':')[0].trim();
  // Clubes: «Real Madrid Club de Fútbol» → «Real Madrid»
  t = t
    .replace(/\s+(Club de Fútbol|Club de Futbol|Fútbol Club|Football Club|Futebol Clube|C\.\s?F\.|F\.\s?C\.|S\.\s?A\.\s?D\.|CF|FC|SAD)$/i, '')
    .replace(/^(Club de Fútbol|Fútbol Club|Football Club)\s+/i, '')
    .trim();
  return t;
}

let nWikidata = 0;
const popularidad = new Map(); // texto en minúsculas -> máx. sitelinks (sirve para ordenar las listas propias)
const anotarPopularidad = (t, links) => {
  const k = t.toLowerCase();
  popularidad.set(k, Math.max(popularidad.get(k) ?? 0, links));
};
for (const { label, links, categoria } of await cargarWikidata()) {
  const cat = CATEGORIAS[categoria];
  const texto = limpiarEtiqueta(label);
  if (!texto || /\d/.test(texto) || texto.split(/\s+/).length > 5 || texto.length > 40) continue;
  if ((categoria === 'famosos' || categoria === 'personajes') && !/^[A-ZÁÉÍÓÚÑÜ]/.test(texto)) continue;
  anadirExtra(texto, cat, links);
  anotarPopularidad(texto, links);
  nWikidata++;
  const corta = CON_CORTA_AUTO.has(categoria) ? formaCortaAuto(texto) : null;
  if (corta) anotarPopularidad(corta, links);
  // Apellido suelto solo para gente/personajes bastante conocidos (evita ruido)
  if (corta && links >= (categoria === 'famosos' ? 70 : 20)) anadirExtra(corta, cat, links, texto);
}

// 2) Listas propias: siempre por delante de Wikidata. Entre ellas, primero las
//    más populares según Wikidata y luego en el orden del archivo.
const PESO_LISTA = 1e12;
let nLista = 0;
for (const [nombre, cat] of Object.entries(CATEGORIAS)) {
  const archivo = path.join(RAIZ, 'listas', `${nombre}.txt`);
  if (!fs.existsSync(archivo)) continue;
  const lineas = fs.readFileSync(archivo, 'utf8').split(/\r?\n/);
  lineas.forEach((linea, i) => {
    linea = linea.replace(/#.*/, '').trim();
    if (!linea) return;
    const [principal, ...cortas] = linea.split('|').map((s) => s.trim());
    const formas = linea.includes('|') ? cortas.filter(Boolean)
      : CON_CORTA_AUTO.has(nombre) ? [formaCortaAuto(principal)].filter(Boolean) : [];
    const pop = Math.max(popularidad.get(principal.toLowerCase()) ?? 0,
      ...formas.map((f) => popularidad.get(f.toLowerCase()) ?? 0));
    const peso = PESO_LISTA + pop * 1e4 - i;
    anadirExtra(principal, cat, peso);
    nLista++;
    for (const f of formas) if (f.toLowerCase() !== principal.toLowerCase()) anadirExtra(f, cat, peso, principal);
  });
}

// 3) Índice por código
const extrasPorCodigo = new Map();
for (const e of extras.values()) {
  const cod = codificar(e.texto);
  if (!extrasPorCodigo.has(cod)) extrasPorCodigo.set(cod, []);
  extrasPorCodigo.get(cod).push(e);
}
const ficherosX = new Map();
for (const [cod, lista] of extrasPorCodigo) {
  lista.sort((a, b) => b.peso - a.peso || a.texto.length - b.texto.length);
  // Sin repetidos entre categorías: «Messi» famoso y «Messi» documental → solo el primero
  const vistos = new Set();
  const unica = lista.filter((e) => {
    const k = e.texto.toLowerCase();
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  const clave = cod.length === 1 ? cod : cod.slice(0, 2);
  if (!ficherosX.has(clave)) ficherosX.set(clave, {});
  ficherosX.get(clave)[cod] = unica.map((e) => (e.completo ? [e.texto, e.cat, e.completo] : [e.texto, e.cat]));
}
fs.rmSync(SALIDA_X, { recursive: true, force: true });
fs.mkdirSync(SALIDA_X, { recursive: true });
for (const [clave, obj] of ficherosX) {
  fs.writeFileSync(path.join(SALIDA_X, `${clave}.json`), JSON.stringify(obj));
}

const porCategoria = {};
for (const e of extras.values()) porCategoria[e.cat] = (porCategoria[e.cat] ?? 0) + 1;

fs.writeFileSync(
  path.join(RAIZ, 'data', 'info.json'),
  JSON.stringify({
    palabras: total, conjugadas, codigos: porCodigo.size, ficheros: ficheros.size,
    extras: extras.size, porCategoria,
  }),
);
console.log(`Extras: ${extras.size} (listas: ${nLista} líneas, Wikidata: ${nWikidata})`, porCategoria);
