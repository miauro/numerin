# Numerin Palabrin

Generador de palabras por **código fonético**: escribes un número y te propone palabras que lo codifican, para memorizarlo con más facilidad.

## El código

| Cifra | Letras        |
|:-----:|---------------|
| 1     | t, d          |
| 2     | n, ñ          |
| 3     | m, w          |
| 4     | c, k, q       |
| 5     | l, v, ll, y*  |
| 6     | s, z          |
| 7     | f, j          |
| 8     | g, x, ch      |
| 9     | p, b          |
| 0     | r, rr         |

Reglas:

- Se cuenta **por letra escrita**, no por sonido: la C siempre es 4 y la G siempre 8 (*cena* = 42, *gente* = 821).
- Las vocales, con o sin tilde, son relleno y no cuentan.
- La **h** es muda. La **y** vale 5 solo si va seguida de vocal (*yo*, *playa*). Si no (*rey*, *muy*), no cuenta.
- Una consonante doblada cuenta una sola vez: *acción* = 42, *innato* = 21.

Las reglas están en [`js/codigo.js`](js/codigo.js). Si cambias algo ahí, vuelve a generar el diccionario (ver más abajo).

## Qué hace la web

- **Número → palabras**: lista de palabras del diccionario (unas 638 000 formas), ordenadas de más a menos frecuentes.
- **Jerga y tacos**: palabras coloquiales y de barrio de España, y tacos. Salen mezclados con las palabras normales, con un punto de color.
- **Nombres, marcas y cultura pop**: unos 34 000 famosos, personajes, marcas, series, películas, grupos, juegos y clubes, cada uno con su color. Los nombres compuestos salen enteros y por su forma corta (*Rafa Nadal* y *Nadal*).
- **Filtros por categoría**: casillas para mostrar u ocultar jerga, tacos, famosos, personajes, marcas y cultura pop.
- **Varios números a la vez**: sepáralos con espacios, comas, puntos o guiones.
- **Partir números largos**: propone combinaciones de varias palabras (p. ej. 90210 → *por · entre*). Si pulsas un trozo, puedes elegir otra palabra para él.
- **Palabras inventadas**: combinaciones pronunciables que codifican el número, aunque no existan.
- **Filtro de formas verbales conjugadas** (*cantábamos*, *comiendo*…), activado por defecto. Es una detección automática, así que puede fallar con alguna palabra.
- **Mis palabras**: palabras propias que salen las primeras, marcadas con ★. Al escribir una ves su número desglosado letra a letra.
- Si pulsas cualquier palabra, ves su desglose y puedes copiarla o añadirla a tus palabras.

### Mis palabras: dónde se guardan

1. **En el navegador**: lo que añades desde la web se guarda en ese navegador (localStorage).
2. **En el repositorio**: el archivo [`mis-palabras.txt`](mis-palabras.txt), con una palabra por línea, se carga en cualquier dispositivo.

Para pasar las del navegador al repositorio, pulsa **Descargar mis-palabras.txt** y sustituye ese archivo en GitHub. El archivo descargado ya incluye las palabras que había en el repositorio. **Importar .txt** carga una lista en el navegador.

### Listas propias (jerga, tacos, marcas, famosos…)

En la carpeta [`listas/`](listas/) hay un `.txt` por categoría que puedes ampliar a mano. El formato está explicado en [`listas/LEEME.txt`](listas/LEEME.txt). Por ejemplo, `Rafael Nadal | Nadal | Rafa` añade el nombre completo y dos formas cortas. Después de editar las listas hay que regenerar el índice (ver más abajo).

Además de esas listas, el script añade nombres populares de Wikidata: los que tienen artículo en muchas Wikipedias, con un umbral más bajo para lo español. Las consultas están en [`tools/wikidata.mjs`](tools/wikidata.mjs). Lo que está en las listas propias siempre sale por delante.

## Publicar en GitHub Pages

1. Sube el contenido de esta carpeta a un repositorio de GitHub.
2. En el repositorio, ve a **Settings → Pages**.
3. En *Source*, elige **Deploy from a branch**, la rama `main` y la carpeta `/ (root)`.
4. En uno o dos minutos la web estará en `https://<tu-usuario>.github.io/<repositorio>/`.

El archivo `.nojekyll` hace que GitHub sirva los archivos tal cual.

## Probar en local

La web carga el diccionario con `fetch`, así que **no funciona abriendo `index.html` con doble clic**. Hay que usar un servidor local:

```bash
python -m http.server 8000
# y abre http://localhost:8000
```

## Regenerar el diccionario

El índice ya está generado en `data/`. Solo hace falta regenerarlo si cambias las reglas de `js/codigo.js` o las listas de `listas/`:

```bash
node tools/construir-diccionario.mjs   # descarga las fuentes en tools/fuente/ y escribe data/
node tools/pruebas.mjs                 # comprueba las reglas del código
```

Las descargas se guardan en `tools/fuente/` y se reutilizan. Para traer datos nuevos de Wikidata, borra `tools/fuente/wikidata.json` antes de ejecutar el script.

Hace falta Node.js 18 o superior.

## Estructura

```
index.html                    Página
css/estilos.css               Estilos: fondo gris, pasteles y marcos de línea gruesa
js/codigo.js                  Reglas del código fonético y generador de palabras inventadas
js/app.js                     Lógica de la web
data/d/*.json                 Diccionario indexado por número (se carga por trozos)
data/x/*.json                 Jerga, tacos, marcas, famosos, personajes y cultura pop por número
listas/*.txt                  Listas propias por categoría (editables)
tools/wikidata.mjs            Consultas a Wikidata para nombres populares
data/info.json                Estadísticas del diccionario
mis-palabras.txt              Tus palabras propias
tools/construir-diccionario.mjs  Genera data/ a partir de las listas de palabras
tools/pruebas.mjs             Pruebas del código
```

## Créditos

- Lista de palabras: [an-array-of-spanish-words](https://github.com/words/an-array-of-spanish-words) (MIT).
- Frecuencias y tildes: [FrequencyWords](https://github.com/hermitdave/FrequencyWords) de Hermit Dave (CC BY-SA 4.0), basada en OpenSubtitles.
- Nombres populares: [Wikidata](https://www.wikidata.org) (CC0), consultada a través de [QLever](https://qlever.dev).
- La lista base no trae tildes. Se recuperan de la lista de frecuencias, así que las palabras poco comunes pueden aparecer sin tilde. Al número no le afecta, porque las vocales no cuentan.
- Idea inspirada en [CvNumPal](https://www.mnemotecnia.es/cvnumpal).
