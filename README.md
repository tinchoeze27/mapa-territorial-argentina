# Mapa territorial de Argentina

Mapa interactivo con población estimada, densidad y coordenadas de provincias, departamentos, partidos, comunas y localidades censales de Argentina. Buscá por nombre, consultá la ficha del lugar y abrí sus coordenadas en Google Maps.

## Consultas en vivo

El mapa y el buscador consultan el catálogo territorial de Georef directamente. Cuando elegís una provincia, se consulta la estimación de WorldPop para esa jurisdicción. Para un departamento o localidad, el navegador lee el polígono que sirve Georef en formato GeoPackage y se lo envía a WorldPop. El mapa consulta el IGN para dibujar los límites provinciales.

Las fichas muestran la estimación de población a la fecha interpolada entre los valores anuales que publica WorldPop. La densidad estimada usa la superficie del mismo cálculo. Si la serie termina, se muestra el valor y la fecha del último año disponible.

Las fichas de provincia y departamento también consultan la proyección oficial del INDEC al 1 de julio. Un Worker de Cloudflare autentica la consulta al INDEC y devuelve el nombre, la población y la fecha de referencia. [API del Worker](https://indec-territorio.mezequiel27.workers.dev/) · [Proyecciones del INDEC](https://www.indec.gob.ar/indec/web/Nivel3-Tema-2-24)

Las fichas de localidad muestran la población en viviendas particulares del Censo 2022. El Worker sirve ese conteo por código a partir de la tabla censal de REDATAM incorporada al proyecto. [Fuente: INDEC, REDATAM](https://redatam.indec.gob.ar/)

La pestaña **API** permite buscar por nombre o código INDEC y probar consultas en los servicios públicos. Expandí una ruta y presioná **Try it out** y **Execute**. [Swagger en GitHub Pages](https://tinchoeze27.github.io/mapa-territorial-argentina/api/) · [Especificación OpenAPI de las fuentes](api/fuentes.openapi.json)

## Exportación del 28 de noviembre de 2026

La exportación original conserva el Censo 2022 y las estimaciones que estaban publicadas en esa fecha. [Archivo completo](datos/territorio.json) · [Especificación OpenAPI de la exportación](api/openapi.json)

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

Los códigos INDEC son cadenas con ceros iniciales. La exportación contiene tres listas relacionadas y las rutas devuelven archivos estáticos.

| Lista | Relación |
| --- | --- |
| `provincias` | Jurisdicciones, incluida CABA |
| `departamentos` | `provincia_id` |
| `localidades` | `departamento_id` |

## Vista local

Desde la carpeta del repositorio, ejecutá `python3 -m http.server 8000` y abrí [127.0.0.1:8000](http://127.0.0.1:8000/). GitHub Pages publica los archivos de la raíz de `main`.

Swagger UI 5.36.0 y sql.js 1.17.0 están incluidos con sus licencias. [Swagger UI](api/swagger/LICENSE) · [sql.js](sqljs/LICENSE)

## Fuentes

- **INDEC.** Límites del Marco Geoestadístico Nacional. La exportación incluye resultados definitivos del Censo 2022 y proyecciones al 1 de julio de 2026. Los datos censales locales corresponden a población en viviendas particulares. [Geoservicios](https://www.indec.gob.ar/indec/web/Nivel4-Tema-1-16-188) · [Censo 2022](https://www.indec.gob.ar/ftp/cuadros/poblacion/censo2022_indicadores_demograficos.pdf) · [Proyecciones y estimaciones](https://www.indec.gob.ar/indec/web/Nivel3-Tema-2-24)
- **WorldPop.** Estimaciones de Bondarenko y colaboradores (2025), WorldPop Global2 R2025A v1, 100 m, Universidad de Southampton. [API](https://api.worldpop.org/v3/documentation) · [Conjunto de datos](https://doi.org/10.5258/SOTON/WP00839) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Metodología](https://data.worldpop.org/repo/prj/Global_2015_2030/R2025A/doc/Global2_Release_Statement_R2025A_v1.pdf)
- **Georef.** Códigos, coordenadas y polígonos del IGN y del INDEC. [API](https://www.argentina.gob.ar/georef/referencia-completa-de-la-api) · [Fuentes](https://www.argentina.gob.ar/georef/fuentes-de-datos-utilizadas) · [Licencia](https://www.argentina.gob.ar/georef/condiciones-de-uso-y-licencia)
- **IGN.** Capa de provincias y CABA. [Servicio cartográfico](https://ide.ign.gob.ar/geoservicios/rest/services/servicio_fondos/MapServer/0)
- **Mapa base.** Teselas de OpenStreetMap con Leaflet 1.9.4. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [Licencia de Leaflet](leaflet/LICENSE)
