// Pruebas del código fonético.   Uso: node tools/pruebas.mjs
import assert from 'node:assert/strict';
import { codificar, inventar } from '../js/codigo.js';

const casos = {
  // Tabla básica
  tete: '11', dedo: '11', mano: '32', año: '2', wifi: '37', casa: '46', kilo: '45',
  queso: '46', lava: '55', llave: '55', sopa: '69', zapato: '691', foca: '74',
  jefe: '77', gato: '81', xilófono: '8572', chocolate: '8451', bebé: '99', pera: '90',
  perro: '90', ratón: '012',
  // Por letra: C y G no cambian según la vocal
  cena: '42', cielo: '45', gente: '821', girasol: '8065', guiso: '86', pingüino: '9282',
  // H muda (pero CH = 8)
  hola: '5', ahora: '0', búho: '9', hacha: '8',
  // Y: consonante ante vocal = 5; si no, no cuenta
  yo: '5', playa: '955', rey: '0', muy: '3', hoy: '', reyes: '056', yoyó: '55',
  // Dobles cuentan una vez
  acción: '42', innato: '21', carro: '40', calle: '45', perenne: '902',
  // Mayúsculas y tildes
  'ÁRBOL': '095', Ñandú: '221', camión: '432',
};

let fallos = 0;
for (const [palabra, esperado] of Object.entries(casos)) {
  try {
    assert.equal(codificar(palabra), esperado);
  } catch {
    fallos++;
    console.error(`✗ ${palabra}: esperado ${esperado}, obtenido ${codificar(palabra)}`);
  }
}

// Las palabras inventadas siempre deben codificar el número pedido
for (const n of ['1', '0', '31', '314', '90210', '1234567890', '8888']) {
  for (const w of inventar(n, 30)) {
    if (codificar(w) !== n) { fallos++; console.error(`✗ inventada ${w} ≠ ${n}`); }
  }
}

if (fallos) {
  console.error(`\n${fallos} fallo(s)`);
  process.exit(1);
}
console.log(`✓ ${Object.keys(casos).length} palabras y generador correctos`);
