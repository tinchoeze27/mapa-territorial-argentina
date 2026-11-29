# Mapa territorial de Argentina

Mapa interactivo con población, densidad y coordenadas de **24 jurisdicciones, 529 departamentos, partidos y comunas, y 4.023 localidades censales**. Buscá por nombre, consultá la ficha del lugar y abrí sus coordenadas en Google Maps.

## API JSON

La pestaña **API** del mapa abre Swagger UI. Expandí una ruta y presioná **Try it out** y **Execute** para ver la respuesta. [Swagger en GitHub Pages](https://tinchoeze27.github.io/mapa-territorial-argentina/api/) · [Especificación OpenAPI](api/openapi.json)

El buscador de la página API acepta nombres completos o parciales, con o sin tildes. La ruta por nombre exacto usa minúsculas, sin tildes y con guiones entre palabras. Devuelve todas las coincidencias agrupadas por nivel territorial.

| Consulta | Ejemplo |
| --- | --- |
| Buscar por nombre exacto | [`/api/nombres/cordoba.json`](api/nombres/cordoba.json) |
| Todas las provincias y CABA | [`/api/provincias.json`](api/provincias.json) |
| Provincia por ID | [`/api/provincias/14.json`](api/provincias/14.json) |
| Departamentos de una provincia | [`/api/provincias/14/departamentos.json`](api/provincias/14/departamentos.json) |
| Todos los departamentos | [`/api/departamentos.json`](api/departamentos.json) |
| Departamento por ID | [`/api/departamentos/14014.json`](api/departamentos/14014.json) |
| Localidades de un departamento | [`/api/departamentos/14014/localidades.json`](api/departamentos/14014/localidades.json) |
| Todas las localidades | [`/api/localidades.json`](api/localidades.json) |
| Localidad por ID | [`/api/localidades/14014010.json`](api/localidades/14014010.json) |
| Datos completos | [`/api/territorio.json`](api/territorio.json) |

Los códigos INDEC son cadenas con ceros iniciales. Las rutas son de lectura y devuelven archivos estáticos por HTTP. Para filtrar por distancia o por una parte del nombre desde otra aplicación, usá el JSON completo.

## Datos

El navegador lee [territorio.json](datos/territorio.json). La exportación contiene tres listas relacionadas por código INDEC, con población censal, estimación con fecha de referencia, superficie y coordenadas.

| Lista | Relación |
| --- | --- |
| `provincias` | Jurisdicciones, incluida CABA |
| `departamentos` | `provincia_id` |
| `localidades` | `departamento_id` |

## Vista local

Desde la carpeta del repositorio, ejecutá `python3 -m http.server 8000` y abrí [127.0.0.1:8000](http://127.0.0.1:8000/). GitHub Pages publica los archivos de la raíz de `main`.

Después de actualizar `datos/territorio.json`, ejecutá `python3 scripts/exportar-api.py` e incluí los JSON generados en el commit. Swagger UI 5.36.0 está incluido con su [licencia](api/swagger/LICENSE).

## Fuentes

- **INDEC.** Resultados definitivos del Censo 2022. Los datos locales corresponden a población en viviendas particulares. Las densidades usan la población censal y la superficie de cada unidad. [Resultados definitivos](https://www.indec.gob.ar/ftp/cuadros/poblacion/censo2022_indicadores_demograficos.pdf) · [REDATAM](https://redatam.indec.gob.ar/)
- **INDEC.** Estimaciones provinciales y departamentales al 1 de julio de 2026. [Proyecciones y estimaciones](https://www.indec.gob.ar/indec/web/Nivel3-Tema-2-24)
- **WorldPop.** Estimaciones por polígono censal al 28 de noviembre de 2026, interpoladas entre los datos de enero de 2026 y 2027. Bondarenko y colaboradores (2025), WorldPop Global2 R2025A v1, 100 m, Universidad de Southampton. [Conjunto de datos](https://doi.org/10.5258/SOTON/WP00839) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Metodología](https://data.worldpop.org/repo/prj/Global_2015_2030/R2025A/doc/Global2_Release_Statement_R2025A_v1.pdf)
- **Cartografía.** Superficies del Marco Geoestadístico Nacional del INDEC. Coordenadas de Georef para provincias y departamentos, y del INDEC para localidades. Los límites provinciales son una versión adaptada de Georef. [Marco Geoestadístico Nacional](https://portalgeoestadistico.indec.gob.ar/) · [Georef](https://www.argentina.gob.ar/georef/condiciones-de-uso-y-licencia)
- **Mapa base.** Teselas de OpenStreetMap con Leaflet 1.9.4. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [Licencia de Leaflet](leaflet/LICENSE)
