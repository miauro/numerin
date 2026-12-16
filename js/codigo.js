// Código fonético de Numerin Palabrin.
// Módulo compartido entre la web (navegador) y el script de construcción (Node).
//
// Reglas (por letra escrita, no por sonido):
//   1: t, d      2: n, ñ      3: m, w      4: c, k, q    5: l, v, ll
//   6: s, z      7: f, j      8: g, x, ch  9: p, b       0: r, rr
//   - Vocales (con o sin tilde, y la ü) son relleno: no cuentan.
//   - La h es muda (salvo dentro del dígrafo ch).
//   - La y vale 5 cuando es consonante (va seguida de vocal: "yo", "playa");
//     si no ("rey", "y", "muy") es vocal y no cuenta.
//   - Una consonante doblada cuenta una sola vez ("acción" = 42, "innato" = 21).

export const TABLA = [
  { digito: '1', letras: ['t', 'd'] },
  { digito: '2', letras: ['n', 'ñ'] },
  { digito: '3', letras: ['m', 'w'] },
  { digito: '4', letras: ['c', 'k', 'q'] },
  { digito: '5', letras: ['l', 'v', 'll', 'y*'] },
  { digito: '6', letras: ['s', 'z'] },
  { digito: '7', letras: ['f', 'j'] },
  { digito: '8', letras: ['g', 'x', 'ch'] },
  { digito: '9', letras: ['p', 'b'] },
  { digito: '0', letras: ['r', 'rr'] },
];

const MAPA = {
  t: '1', d: '1',
  n: '2', 'ñ': '2',
  m: '3', w: '3',
  c: '4', k: '4', q: '4',
  l: '5', v: '5',
  s: '6', z: '6',
  f: '7', j: '7',
  g: '8', x: '8',
  p: '9', b: '9',
  r: '0',
};

const VOCALES = new Set(['a', 'e', 'i', 'o', 'u']);

/** Minúsculas y sin tildes/diéresis, conservando la ñ. */
export function normalizar(palabra) {
  return palabra
    .toLowerCase()
    .replace(/ñ/g, '\u0001')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\u0001/g, 'ñ');
}

/**
 * Descompone una palabra en piezas { texto, digito } (digito = '' si no cuenta).
 * Útil para mostrar cómo se ha calculado el número.
 */
export function desglosar(palabra) {
  const s = normalizar(palabra);
  const piezas = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const sig = s[i + 1];

    if (ch === 'c' && sig === 'h') {
      piezas.push({ texto: 'ch', digito: '8' });
      i++;
      continue;
    }
    if (ch === 'y') {
      piezas.push({ texto: 'y', digito: sig !== undefined && VOCALES.has(sig) ? '5' : '' });
      continue;
    }
    const d = MAPA[ch];
    if (d === undefined) {
      // vocal, h u otro carácter: relleno
      piezas.push({ texto: ch, digito: '' });
      continue;
    }
    // Consonante doblada (cc, nn, ll, rr, ...): cuenta una sola vez
    if (i > 0 && s[i - 1] === ch) {
      piezas[piezas.length - 1].texto += ch;
      continue;
    }
    piezas.push({ texto: ch, digito: d });
  }
  return piezas;
}

/** Número (como cadena de dígitos) que codifica una palabra. */
export function codificar(palabra) {
  let out = '';
  for (const p of desglosar(palabra)) out += p.digito;
  return out;
}

// ---------------------------------------------------------------------------
// Generador de palabras inventadas (pronunciables) para un número.

const SILABAS = {
  '1': [['t', 3], ['d', 3]],
  '2': [['n', 4], ['ñ', 1]],
  '3': [['m', 5], ['w', 1]],
  '4': [['c', 3], ['k', 1], ['qu', 2]],
  '5': [['l', 3], ['v', 3], ['ll', 1]],
  '6': [['s', 3], ['z', 2]],
  '7': [['f', 3], ['j', 3]],
  '8': [['g', 3], ['x', 1], ['ch', 2]],
  '9': [['p', 3], ['b', 3]],
  '0': [['r', 4], ['rr', 2]],
};
const VOCALES_LISTA = ['a', 'e', 'i', 'o', 'u'];
const FINALES = new Set(['l', 'n', 'r', 's', 'z', 'd']);

function elegir(pesos, rnd) {
  const total = pesos.reduce((a, [, p]) => a + p, 0);
  let x = rnd() * total;
  for (const [v, p] of pesos) {
    x -= p;
    if (x < 0) return v;
  }
  return pesos[pesos.length - 1][0];
}

function vocalPara(cons, rnd) {
  if (cons === 'qu') return rnd() < 0.5 ? 'e' : 'i';
  if (cons === 'w') return ['a', 'e', 'i'][Math.floor(rnd() * 3)];
  return VOCALES_LISTA[Math.floor(rnd() * 5)];
}

/**
 * Genera hasta `cantidad` palabras inventadas que codifican `numero`.
 * Todas se verifican con codificar() antes de devolverse.
 */
export function inventar(numero, cantidad = 40, rnd = Math.random) {
  if (!/^\d+$/.test(numero)) return [];
  const resultado = new Set();
  const intentos = cantidad * 40;
  for (let t = 0; t < intentos && resultado.size < cantidad; t++) {
    let w = '';
    if (rnd() < 0.15) w += VOCALES_LISTA[Math.floor(rnd() * 5)];
    for (let i = 0; i < numero.length; i++) {
      let cons = elegir(SILABAS[numero[i]], rnd);
      if (cons === 'rr' && w === '') cons = 'r';
      const ultima = i === numero.length - 1;
      w += cons;
      if (ultima && cons.length === 1 && FINALES.has(cons) && w.length > 1 && rnd() < 0.35) break;
      w += vocalPara(cons, rnd);
    }
    if (codificar(w) === numero) resultado.add(w);
  }
  return [...resultado];
}
