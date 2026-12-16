import { codificar, desglosar, inventar, TABLA } from './codigo.js';

// ---------------------------------------------------------------------------
// Utilidades

const $ = (sel) => document.querySelector(sel);

function el(etiqueta, attrs = {}, ...hijos) {
  const n = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const h of hijos.flat()) {
    if (h === null || h === undefined || h === false) continue;
    n.append(h instanceof Node ? h : document.createTextNode(String(h)));
  }
  return n;
}

const fmt = new Intl.NumberFormat('es-ES');

function leerLocal(clave, porDefecto) {
  try {
    const v = localStorage.getItem(clave);
    return v === null ? porDefecto : JSON.parse(v);
  } catch {
    return porDefecto;
  }
}
function guardarLocal(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

let temporizadorAviso;
function avisar(texto) {
  const a = $('#aviso');
  a.textContent = texto;
  a.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { a.hidden = true; }, 2200);
}

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar('Copiado');
  } catch {
    avisar('No se pudo copiar');
  }
}

// ---------------------------------------------------------------------------
// Diccionario (cargado bajo demanda en trozos: data/d/<clave>.json)

const ficheros = new Map(); // clave -> objeto { codigo: "pal1 ~pal2 ..." }
const ficherosX = new Map(); // clave -> objeto { codigo: [[texto, cat, completo?], ...] }
const pendientes = new Map(); // "d/clave" | "x/clave" -> Promise

const claveDe = (cod) => (cod.length === 1 ? cod : cod.slice(0, 2));

function cargarUno(carpeta, clave, destino) {
  const id = `${carpeta}/${clave}`;
  if (destino.has(clave)) return Promise.resolve();
  if (!pendientes.has(id)) {
    pendientes.set(id, fetch(`data/${id}.json`)
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => { pendientes.delete(id); return null; })
      .then((obj) => { if (obj) destino.set(clave, obj); }));
  }
  return pendientes.get(id);
}

function cargarFichero(clave) {
  return Promise.all([cargarUno('d', clave, ficheros), cargarUno('x', clave, ficherosX)]);
}

/** Carga todo lo necesario para buscar `numero` completo y sus subtrozos. */
async function prepararNumero(numero) {
  const claves = new Set();
  for (let i = 0; i < numero.length; i++) {
    claves.add(numero[i]);
    if (i + 1 < numero.length) claves.add(numero.slice(i, i + 2));
  }
  await Promise.all([...claves].map(cargarFichero));
}

function palabrasDiccionario(cod) {
  const obj = ficheros.get(claveDe(cod));
  const cadena = obj?.[cod];
  if (!cadena) return [];
  return cadena.split(' ').map((w) => (w[0] === '~' ? { w: w.slice(1), conj: true } : { w, conj: false }));
}

/** Extras (jerga, tacos, marcas, famosos, personajes, cultura): [{ w, cat, completo }] */
function extrasDe(cod) {
  const lista = ficherosX.get(claveDe(cod))?.[cod];
  if (!lista) return [];
  return lista.map(([w, cat, completo]) => ({ w, cat, completo: completo ?? null }));
}

// Categorías de extras. «palabra» = sale mezclada con las palabras normales;
// si no, sale en la sección de nombres.
const CATEGORIAS = {
  j: { nombre: 'Jerga', palabra: true },
  t: { nombre: 'Tacos', palabra: true },
  f: { nombre: 'Famosos', palabra: false },
  p: { nombre: 'Personajes', palabra: false },
  m: { nombre: 'Marcas', palabra: false },
  c: { nombre: 'Cultura pop', palabra: false },
};

// ---------------------------------------------------------------------------
// Mis palabras: archivo del repo (mis-palabras.txt) + navegador (localStorage)

const CLAVE_MIAS = 'numerin-palabrin:mis-palabras';
const CLAVE_OPC = 'numerin-palabrin:opciones';

let miasRepo = [];
let miasNavegador = leerLocal(CLAVE_MIAS, []);
if (!Array.isArray(miasNavegador)) miasNavegador = [];

function parsearLista(texto) {
  return texto
    .split(/\r?\n/)
    .map((l) => l.replace(/#.*/, '').trim())
    .filter(Boolean);
}

async function cargarMiasRepo() {
  try {
    const r = await fetch('mis-palabras.txt', { cache: 'no-cache' });
    if (r.ok) miasRepo = parsearLista(await r.text());
  } catch { /* sin archivo: no pasa nada */ }
}

/** Lista combinada sin duplicados: [{ w, origen: 'repo' | 'navegador' }] */
function todasMias() {
  const vistas = new Set();
  const out = [];
  for (const [lista, origen] of [[miasRepo, 'repo'], [miasNavegador, 'navegador']]) {
    for (const w of lista) {
      const k = w.toLowerCase();
      if (vistas.has(k) || !codificar(w)) continue;
      vistas.add(k);
      out.push({ w, origen });
    }
  }
  return out;
}

let miasPorCodigo = new Map();
function reindexarMias() {
  miasPorCodigo = new Map();
  for (const m of todasMias()) {
    const c = codificar(m.w);
    if (!miasPorCodigo.has(c)) miasPorCodigo.set(c, []);
    miasPorCodigo.get(c).push(m);
  }
  limpiarCaches();
}

function esMia(w) {
  const k = w.toLowerCase();
  return todasMias().some((m) => m.w.toLowerCase() === k);
}

function anadirMia(w) {
  w = w.trim();
  if (!w) return false;
  if (!codificar(w)) { avisar('Esa palabra no tiene ninguna consonante con valor'); return false; }
  if (esMia(w)) { avisar('Ya está en tus palabras'); return false; }
  miasNavegador.push(w);
  if (!guardarLocal(CLAVE_MIAS, miasNavegador)) avisar('No se pudo guardar en el navegador');
  else avisar(`«${w}» añadida`);
  reindexarMias();
  pintarMias();
  refrescarResultados();
  return true;
}

function quitarMia(w) {
  miasNavegador = miasNavegador.filter((x) => x !== w);
  guardarLocal(CLAVE_MIAS, miasNavegador);
  reindexarMias();
  pintarMias();
  refrescarResultados();
}

// ---------------------------------------------------------------------------
// Opciones

const opcionesGuardadas = leerLocal(CLAVE_OPC, {}) ?? {};
const opciones = {
  ocultarConjugadas: opcionesGuardadas.ocultarConjugadas ?? true,
  cats: { j: true, t: true, f: true, p: true, m: true, c: true, ...(opcionesGuardadas.cats ?? {}) },
};

// ---------------------------------------------------------------------------
// Palabras para un código (mías + diccionario, filtradas)

const cachePalabras = new Map();
const cacheNombres = new Map();

/**
 * Palabras para un código: [{ w, mia, conj, cat }]
 * Orden: mías → 3 primeras del diccionario → jerga y tacos → resto del diccionario.
 */
function palabrasPara(cod) {
  if (cachePalabras.has(cod)) return cachePalabras.get(cod);
  const vistas = new Set();
  const out = [];
  for (const m of miasPorCodigo.get(cod) ?? []) {
    vistas.add(m.w.toLowerCase());
    out.push({ w: m.w, mia: true, conj: false, cat: null });
  }
  const jerga = [];
  for (const e of extrasDe(cod)) {
    if (!CATEGORIAS[e.cat]?.palabra || !opciones.cats[e.cat]) continue;
    if (vistas.has(e.w.toLowerCase())) continue;
    vistas.add(e.w.toLowerCase());
    jerga.push({ w: e.w, mia: false, conj: false, cat: e.cat });
  }
  // Las palabras marcadas como tacos no deben colarse por el diccionario si están ocultos
  const tacosOcultos = !opciones.cats.t
    ? new Set(extrasDe(cod).filter((e) => e.cat === 't').map((e) => e.w.toLowerCase()))
    : null;
  const dic = [];
  for (const p of palabrasDiccionario(cod)) {
    if (opciones.ocultarConjugadas && p.conj) continue;
    const k = p.w.toLowerCase();
    if (vistas.has(k) || tacosOcultos?.has(k)) continue;
    dic.push({ w: p.w, mia: false, conj: p.conj, cat: null });
  }
  // Las 3 palabras más frecuentes del diccionario, luego jerga y tacos, luego el resto
  out.push(...dic.slice(0, 3), ...jerga, ...dic.slice(3));
  cachePalabras.set(cod, out);
  return out;
}

/** Nombres (famosos, personajes, marcas, cultura pop): [{ w, cat, completo }] */
function nombresPara(cod) {
  if (cacheNombres.has(cod)) return cacheNombres.get(cod);
  const out = extrasDe(cod).filter((e) => !CATEGORIAS[e.cat]?.palabra && opciones.cats[e.cat]);
  cacheNombres.set(cod, out);
  return out;
}

/** Todo lo que vale para un trozo de un número partido. */
function opcionesTrozo(cod) {
  return [...palabrasPara(cod), ...nombresPara(cod)];
}

function limpiarCaches() {
  cachePalabras.clear();
  cacheNombres.clear();
}

// ---------------------------------------------------------------------------
// Partir un número largo en varias palabras

function particiones(numero, maximo = 40) {
  const L = numero.length;
  const hay = (i, j) => opcionesTrozo(numero.slice(i, j)).length > 0;

  // Mínimo de trozos necesarios desde cada posición
  const minimo = new Array(L + 1).fill(Infinity);
  minimo[L] = 0;
  for (let i = L - 1; i >= 0; i--) {
    for (let j = i + 1; j <= L; j++) {
      if (minimo[j] + 1 < minimo[i] && hay(i, j)) minimo[i] = minimo[j] + 1;
    }
  }
  if (!Number.isFinite(minimo[0])) return [];

  const limite = Math.max(2, minimo[0]) + 1;
  const encontradas = [];
  let pasos = 0;
  const trozos = [];
  (function buscar(i) {
    if (encontradas.length >= maximo * 5 || ++pasos > 200000) return;
    if (i === L) {
      if (trozos.length > 1) encontradas.push([...trozos]);
      return;
    }
    for (let j = L; j > i; j--) {
      if (trozos.length + 1 + minimo[j] > limite) continue;
      if (!hay(i, j)) continue;
      trozos.push(numero.slice(i, j));
      buscar(j);
      trozos.pop();
    }
  })(0);

  const puntuar = (p) => p.length * 100 + p.reduce((s, c) => s + opcionesTrozo(c)[0].w.length, 0);
  return encontradas
    .map((p) => ({ p, puntos: puntuar(p) }))
    .sort((a, b) => a.puntos - b.puntos)
    .slice(0, maximo)
    .map((x) => x.p);
}

// ---------------------------------------------------------------------------
// Pintado de resultados

const POR_PAGINA = 120;
let numerosActuales = [];

function tituloDe(p) {
  const partes = [];
  if (p.completo) partes.push(p.completo);
  if (p.cat) partes.push(CATEGORIAS[p.cat].nombre);
  if (p.mia) partes.push('Mis palabras');
  if (p.conj) partes.push('Forma verbal conjugada');
  return partes.join(' · ') || undefined;
}

function claseChip(p, extra = '') {
  return ['chip', p.mia && 'mia', p.conj && 'conj', p.cat && `cat-${p.cat}`, extra].filter(Boolean).join(' ');
}

function chipPalabra(p, extraClase = '', alPulsar = () => abrirDetalle(p)) {
  return el('button', {
    type: 'button',
    class: claseChip(p, extraClase),
    title: tituloDe(p),
    onclick: alPulsar,
  }, p.w, p.completo ? el('span', { class: 'completo' }, p.completo) : null);
}

function listaPaginada(palabras, crearChip) {
  const cont = el('div', { class: 'chips' });
  const pie = el('div', { class: 'mas' });
  let mostradas = 0;
  function mas() {
    const hasta = Math.min(palabras.length, mostradas + POR_PAGINA);
    const frag = document.createDocumentFragment();
    for (let i = mostradas; i < hasta; i++) frag.append(crearChip(palabras[i]));
    cont.append(frag);
    mostradas = hasta;
    pie.replaceChildren();
    if (mostradas < palabras.length) {
      pie.append(el('button', { type: 'button', class: 'boton pequeno', onclick: mas },
        `Ver más (${fmt.format(palabras.length - mostradas)} restantes)`));
    }
  }
  mas();
  return el('div', {}, cont, pie);
}

function seccion(titulo, contador, abierta, cuerpo) {
  return el('details', { class: 'seccion', open: abierta },
    el('summary', {}, titulo, contador !== null ? el('span', { class: 'contador' }, contador) : null),
    el('div', { class: 'seccion-cuerpo' }, cuerpo));
}

function seccionInventadas(numero) {
  const cuerpo = el('div');
  function generar() {
    const palabras = inventar(numero, 30).map((w) => ({ w, mia: false, conj: false }));
    cuerpo.replaceChildren(
      palabras.length
        ? el('div', { class: 'chips' }, palabras.map((p) => chipPalabra(p, 'inventada')))
        : el('p', { class: 'vacio' }, 'No se han podido generar palabras.'),
      el('div', { class: 'mas' },
        el('button', { type: 'button', class: 'boton pequeno', onclick: generar }, '↻ Generar otras')),
    );
  }
  generar();
  return seccion('Inventadas', 'combinaciones pronunciables', true, cuerpo);
}

function filaParticion(trozos) {
  const fila = el('div', { class: 'particion' });
  trozos.forEach((cod, idx) => {
    if (idx > 0) fila.append(el('span', { class: 'sep', 'aria-hidden': 'true' }, '·'));
    const lista = opcionesTrozo(cod);
    const clasePal = (p) => 't-pal' + (p.mia ? ' mia' : '') + (p.cat ? ` cat-${p.cat}` : '');
    const pal = el('span', { class: clasePal(lista[0]) }, lista[0].w);
    const boton = el('button', {
      type: 'button',
      class: 'trozo',
      title: `Elegir otra palabra para ${cod} (${lista.length})`,
      onclick: () => abrirSelector(cod, (p) => {
        pal.textContent = p.w;
        pal.className = clasePal(p);
      }),
    }, el('span', { class: 't-num' }, cod), pal);
    fila.append(boton);
  });
  return fila;
}

function seccionParticiones(numero, hayDirectas) {
  const lista = particiones(numero);
  let cuerpo;
  if (!lista.length) {
    cuerpo = el('p', { class: 'vacio' }, 'No se ha encontrado ninguna forma de partirlo.');
  } else {
    const cont = el('div', { class: 'particiones' });
    const pie = el('div', { class: 'mas' });
    let mostradas = 0;
    const mas = () => {
      const hasta = Math.min(lista.length, mostradas + 8);
      for (let i = mostradas; i < hasta; i++) cont.append(filaParticion(lista[i]));
      mostradas = hasta;
      pie.replaceChildren();
      if (mostradas < lista.length) {
        pie.append(el('button', { type: 'button', class: 'boton pequeno', onclick: mas }, 'Ver más combinaciones'));
      }
    };
    mas();
    cuerpo = el('div', {},
      el('p', { class: 'ayuda', style: 'margin:0 0 8px' }, 'Pulsa un trozo para elegir otra palabra.'),
      cont, pie);
  }
  const abierta = !hayDirectas || numero.length >= 5;
  return seccion('Partido en varias palabras', lista.length ? `${lista.length}${lista.length >= 40 ? '+' : ''}` : '0', abierta, cuerpo);
}

function tarjetaNumero(numero) {
  const palabras = palabrasPara(numero);
  const totalDirectas = palabras.length + nombresPara(numero).length;
  const tarjeta = el('article', { class: 'tarjeta' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h2', { class: 'num' }, numero),
      el('span', { class: 'resumen' },
        `${numero.length} cifra${numero.length > 1 ? 's' : ''} · ${fmt.format(totalDirectas)} resultado${totalDirectas === 1 ? '' : 's'}`)),
  );

  tarjeta.append(seccion('Palabras', fmt.format(palabras.length), true,
    palabras.length
      ? listaPaginada(palabras, (p) => chipPalabra(p))
      : el('p', { class: 'vacio' }, 'No hay palabras del diccionario para este número exacto.')));

  const nombres = nombresPara(numero);
  if (Object.entries(CATEGORIAS).some(([k, c]) => !c.palabra && opciones.cats[k])) {
    tarjeta.append(seccion('Nombres, marcas y cultura pop', fmt.format(nombres.length), nombres.length > 0,
      nombres.length
        ? listaPaginada(nombres, (p) => chipPalabra(p))
        : el('p', { class: 'vacio' }, 'Ningún nombre para este número exacto.')));
  }

  if (numero.length >= 2) tarjeta.append(seccionParticiones(numero, palabras.length + nombres.length > 0));
  tarjeta.append(seccionInventadas(numero));
  return tarjeta;
}

function extraerNumeros(texto) {
  return [...new Set(texto.split(/[^\d]+/).filter(Boolean))];
}

const MAX_CIFRAS = 40;

async function buscar(texto) {
  const numeros = extraerNumeros(texto);
  const cont = $('#resultados');
  if (!numeros.length) {
    cont.replaceChildren();
    $('#estado').textContent = texto.trim() ? 'Escribe solo cifras (y separadores).' : '';
    return;
  }
  const largos = numeros.filter((n) => n.length > MAX_CIFRAS);
  numerosActuales = numeros.filter((n) => n.length <= MAX_CIFRAS);
  $('#estado').textContent = 'Buscando…';
  await Promise.all(numerosActuales.map(prepararNumero));
  pintarResultados();
  $('#estado').textContent = largos.length ? `Se han omitido números de más de ${MAX_CIFRAS} cifras.` : '';
  if (numerosActuales.some((n) => ![...n].every((_, i) => ficheros.has(n[i])))) {
    $('#estado').textContent = 'No se pudo cargar parte del diccionario. ¿Estás abriendo la web desde un servidor?';
  }
}

function pintarResultados() {
  $('#resultados').replaceChildren(...numerosActuales.map(tarjetaNumero));
}

function refrescarResultados() {
  if (numerosActuales.length) pintarResultados();
}

// ---------------------------------------------------------------------------
// Diálogos: detalle de una palabra y selector de palabra para un trozo

function desgloseVisual(palabra) {
  return el('div', { class: 'desglose', 'aria-label': `Desglose de ${palabra}` },
    desglosar(palabra).map((p) => el('span', { class: 'l' + (p.digito ? ' cuenta' : '') },
      el('span', { class: 'letra' }, p.texto),
      el('span', { class: 'd' }, p.digito))));
}

function abrirDialogo(...contenido) {
  $('#dialogo-cuerpo').replaceChildren(...contenido);
  const d = $('#dialogo');
  if (!d.open) d.showModal();
}

function abrirDetalle(p) {
  const palabra = p.w;
  const yaMia = esMia(palabra);
  const info = [p.cat && CATEGORIAS[p.cat].nombre, p.completo, p.conj && 'Forma verbal conjugada'].filter(Boolean);
  abrirDialogo(
    el('h3', {}, palabra),
    info.length ? el('p', { class: 'ayuda', style: 'margin:0' }, info.join(' · ')) : null,
    el('p', { class: 'ayuda', style: 'margin:0' }, `Número: `, el('strong', {}, codificar(palabra))),
    desgloseVisual(palabra),
    el('div', { class: 'acciones' },
      el('button', { type: 'button', class: 'boton', onclick: () => copiar(palabra) }, 'Copiar'),
      yaMia
        ? el('span', { class: 'ayuda' }, '★ Está en tus palabras')
        : el('button', {
          type: 'button',
          class: 'boton',
          onclick: () => { if (anadirMia(palabra)) $('#dialogo').close(); },
        }, '★ Añadir a mis palabras')),
  );
}

function abrirSelector(cod, alElegir) {
  const palabras = opcionesTrozo(cod);
  abrirDialogo(
    el('h3', {}, cod),
    el('p', { class: 'ayuda', style: 'margin:0 0 10px' }, `${fmt.format(palabras.length)} opciones · elige una`),
    listaPaginada(palabras, (p) => chipPalabra(p, '', () => { alElegir(p); $('#dialogo').close(); })),
  );
}

// Cerrar el diálogo pulsando fuera
$('#dialogo').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) e.currentTarget.close();
});

// ---------------------------------------------------------------------------
// Panel "Mis palabras"

function pintarMias() {
  const lista = todasMias().sort((a, b) => {
    const ca = codificar(a.w);
    const cb = codificar(b.w);
    return ca.length - cb.length || ca.localeCompare(cb) || a.w.localeCompare(b.w, 'es');
  });
  const cont = $('#lista-mias');
  if (!lista.length) {
    cont.replaceChildren(el('p', { class: 'vacio' }, 'Todavía no has añadido ninguna palabra.'));
    return;
  }
  cont.replaceChildren(...lista.map((m) => el('div', { class: 'fila-mia' },
    el('span', { class: 'pal' }, m.w),
    el('span', { class: 'codigo' }, codificar(m.w)),
    el('span', { class: 'origen' }, m.origen === 'repo' ? 'repositorio' : 'navegador'),
    m.origen === 'navegador'
      ? el('button', {
        type: 'button', class: 'boton icono pequeno', 'aria-label': `Quitar ${m.w}`, title: 'Quitar',
        onclick: () => quitarMia(m.w),
      }, '✕')
      : el('span', { title: 'Para quitarla, edita mis-palabras.txt en el repositorio' }, '🔒'),
  )));
}

function textoListaMias() {
  const lista = todasMias().map((m) => m.w).sort((a, b) => a.localeCompare(b, 'es'));
  return [
    '# Mis palabras para Numerin Palabrin',
    '# Una palabra por línea. Las líneas que empiezan por # se ignoran.',
    ...lista,
    '',
  ].join('\n');
}

function vistaPreviaMia() {
  const w = $('#entrada-mia').value.trim();
  const cont = $('#vista-mia');
  if (!w) { cont.replaceChildren(); return; }
  const cod = codificar(w);
  cont.replaceChildren(
    desgloseVisual(w),
    cod
      ? el('span', {}, 'Número: ', el('span', { class: 'resultado-num' }, cod))
      : el('span', { class: 'ayuda' }, 'No tiene consonantes con valor.'),
  );
}

$('#entrada-mia').addEventListener('input', vistaPreviaMia);
$('#form-mia').addEventListener('submit', (e) => {
  e.preventDefault();
  const entrada = $('#entrada-mia');
  const palabras = entrada.value.split(/[\s,;]+/).filter(Boolean);
  let alguna = false;
  for (const w of palabras) alguna = anadirMia(w) || alguna;
  if (alguna) { entrada.value = ''; vistaPreviaMia(); }
});

$('#btn-descargar').addEventListener('click', () => {
  const blob = new Blob([textoListaMias()], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: 'mis-palabras.txt' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('#btn-copiar-lista').addEventListener('click', () => copiar(textoListaMias()));

$('#archivo-importar').addEventListener('change', async (e) => {
  const archivo = e.target.files?.[0];
  if (!archivo) return;
  const nuevas = parsearLista(await archivo.text());
  let n = 0;
  for (const w of nuevas) {
    if (codificar(w) && !esMia(w)) { miasNavegador.push(w); n++; }
  }
  guardarLocal(CLAVE_MIAS, miasNavegador);
  reindexarMias();
  pintarMias();
  refrescarResultados();
  avisar(`${n} palabra${n === 1 ? '' : 's'} importada${n === 1 ? '' : 's'}`);
  e.target.value = '';
});

// ---------------------------------------------------------------------------
// Tabla del código

$('#tabla-codigo').replaceChildren(...TABLA.map((f) => el('div', { class: 'celda-codigo' },
  el('span', { class: 'dig' }, f.digito),
  el('span', { class: 'let' }, f.letras.join(', ')))));

// ---------------------------------------------------------------------------
// Arranque

const optConj = $('#opt-conjugadas');
optConj.checked = opciones.ocultarConjugadas;
optConj.addEventListener('change', () => {
  opciones.ocultarConjugadas = optConj.checked;
  guardarLocal(CLAVE_OPC, opciones);
  limpiarCaches();
  refrescarResultados();
});

$('#filtros-cat').replaceChildren(...Object.entries(CATEGORIAS).map(([k, c]) => {
  const casilla = el('input', { type: 'checkbox', checked: opciones.cats[k] });
  casilla.addEventListener('change', () => {
    opciones.cats[k] = casilla.checked;
    guardarLocal(CLAVE_OPC, opciones);
    limpiarCaches();
    refrescarResultados();
  });
  return el('label', { class: `filtro cat-${k}` }, casilla, el('span', { class: 'punto', 'aria-hidden': 'true' }), c.nombre);
}));

$('#form-buscar').addEventListener('submit', (e) => {
  e.preventDefault();
  const texto = $('#entrada-numero').value;
  const url = new URL(location.href);
  if (texto.trim()) url.searchParams.set('n', texto.trim()); else url.searchParams.delete('n');
  history.replaceState(null, '', url);
  buscar(texto);
});

fetch('data/info.json')
  .then((r) => (r.ok ? r.json() : null))
  .then((info) => {
    if (info) {
      $('#info-diccionario').textContent = `Diccionario: ${fmt.format(info.palabras)} formas`
        + (info.extras ? ` · ${fmt.format(info.extras)} nombres, marcas, jerga y cultura pop.` : '.');
    }
  })
  .catch(() => {});

await cargarMiasRepo();
reindexarMias();
pintarMias();

const inicial = new URL(location.href).searchParams.get('n');
if (inicial) {
  $('#entrada-numero').value = inicial;
  buscar(inicial);
}
$('#entrada-numero').focus();
