# Mapa territorial de Argentina

Mapa interactivo con población estimada, densidad y coordenadas de provincias, departamentos, partidos, comunas y localidades censales de Argentina. Buscá por nombre, consultá la ficha del lugar y abrí sus coordenadas en Google Maps.

[Abrir el mapa](https://tinchoeze27.github.io/mapa-territorial-argentina/) · [Valor de terrenos](https://tinchoeze27.github.io/mapa-territorial-argentina/valorterritorio/) · [Probar las consultas en Swagger](https://tinchoeze27.github.io/mapa-territorial-argentina/api/)

## APIs y fuentes de datos

| API o fuente | Datos que usa el mapa | Acceso |
| --- | --- | --- |
| **Georef v2.0** | Nombres, códigos INDEC y coordenadas de provincias, departamentos y localidades censales. También provee los polígonos de departamentos y localidades en GeoPackage. | El navegador consulta `/provincias`, `/departamentos` y `/localidades-censales`. Swagger también permite consultar `/ubicacion`. [Documentación de Georef](https://www.argentina.gob.ar/georef/referencia-completa-de-la-api) |
| **IGN · ArcGIS REST** | Límites de provincias y CABA para dibujar el mapa. | El navegador consulta la capa **Provincias** con `GET /query` en GeoJSON. [Servicio cartográfico del IGN](https://ide.ign.gob.ar/geoservicios/rest/services/servicio_fondos/MapServer/0) |
| **WorldPop v3** | Población estimada y superficie. El mapa calcula la densidad con esos dos datos. | Consulta `GET /catalog` para conocer los años disponibles, `GET /countries/ARG/units` para provincias y `POST /population` con el polígono de Georef para departamentos y localidades. [Documentación de WorldPop](https://api.worldpop.org/v3/documentation) |
| **API del INDEC v1** | Estimaciones y proyecciones oficiales al 1 de julio. Provincias y CABA de 2022 a 2040, y departamentos, partidos y comunas de 2022 a 2035. | El Worker consulta `/proyecciones_poblacion_jurisdiccion_2022_2040` y `/estimaciones_poblacion_departamento_2022_2035` con un JWT guardado en Cloudflare. [Catálogo API-INDEC](https://api.indec.gob.ar/docs) · [Proyecciones oficiales](https://www.indec.gob.ar/indec/web/Nivel3-Tema-2-24) |
| **INDEC · REDATAM** | Conteo del Censo 2022 de personas en viviendas particulares, agrupado por código de localidad censal. | El Worker sirve el conteo desde la tabla extraída de REDATAM e incorporada al proyecto. [REDATAM del INDEC](https://redatam.indec.gob.ar/) |

El mapa interpola los valores anuales de WorldPop para estimar la población a la fecha de consulta. Si la serie termina, muestra el valor y la fecha del último año disponible. Cada ficha indica la fuente y la fecha de cada dato de población. [Metodología de WorldPop](https://data.worldpop.org/repo/prj/Global_2015_2030/R2025A/doc/Global2_Release_Statement_R2025A_v1.pdf)

Leaflet 1.9.4 carga las imágenes del mapa base desde `tile.openstreetmap.org`. El botón **Abrir en Google Maps** usa un enlace con la latitud y longitud elegidas. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [Licencia de Leaflet](leaflet/LICENSE)

## Valor de terrenos

La página `/valorterritorio/` consulta el **valor unitario oficial de la tierra libre de mejoras** en Córdoba. El navegador consulta los geoservicios WFS de IDECOR y Catastro Córdoba para el punto elegido. Las capas del estudio 2025, vigentes desde el 1 de enero de 2026, publican el valor urbano por parcela en ARS/m² y el rural por celdas de 25 hectáreas en ARS/ha. [Mapa urbano](https://mapascordoba.gob.ar/viewer/mapa/614) · [Mapa rural](https://mapascordoba.gob.ar/viewer/mapa/615) · [Resolución 23/2025](https://www.catastrocordoba.gob.ar/wp-content/uploads/2026/01/resolucion_23_2025_actualizacion_de_valores_de_la_tierra_2.pdf)

El importe urbano total es una estimación del valor unitario multiplicado por la superficie de la parcela. En el área rural se muestra la valuación de la tierra del Catastro de Córdoba cuando la parcela la publica. La ficha muestra primero los dólares y debajo los pesos. La conversión indica la fecha del último tipo de cambio publicado por el BCRA. [Cotizaciones del BCRA](https://estadisticas-cambiarias.bcra.apidocs.ar/)

El selector permite buscar calles en todas las jurisdicciones mediante Georef. El mapa admite zoom con la rueda y muestra el domicilio aproximado y las coordenadas del punto consultado. La página usa Esri para completar el domicilio cuando Georef no devuelve la altura. [Georef](https://www.argentina.gob.ar/georef) · [Geocodificación inversa de Esri](https://developers.arcgis.com/rest/geocode/reverse-geocode/)

La búsqueda devuelve partido, partida y superficie de GeoARBA en provincia de Buenos Aires. En Mendoza muestra la nomenclatura del parcelario urbano de IDE Mendoza y, en la capital, el domicilio de la parcela cuando Catastro lo publica. Los valores monetarios de esas jurisdicciones se consultan en sus portales de valuación. [ARBA](https://web.arba.gov.ar/consulta-de-valuaci%C3%B3n-fiscal-del-impuesto-inmobiliario) · [IDE Mendoza](https://ide.mendoza.gov.ar/server/rest/services/Hosted) · [Catastro de Ciudad de Mendoza](https://geoportalciudadano.ciudaddemendoza.gob.ar/) · [Observatorio de Valores de ATM](https://atm.mendoza.gov.ar/datos-de-interes/observatorio-de-valores/)

La API JSON recibe `lat` y `lon`, o `direccion` con código `provincia` y `localidad` opcional. Devuelve los valores donde hay cobertura, la geometría de parcela o celda y la fuente. Una búsqueda puede devolver varias opciones para elegir. [Por coordenadas](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?lat=-31.1137&lon=-64.4838) · [Por dirección](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?direccion=Buenos%20Aires%20100&localidad=Cordoba&provincia=14) · [Código del Worker](valorterritorio/worker/)

## Probar la API

La pestaña **API** permite buscar por nombre o código INDEC. Para ejecutar una consulta, expandí su ruta en Swagger y presioná **Try it out** y **Execute**. [Swagger en GitHub Pages](https://tinchoeze27.github.io/mapa-territorial-argentina/api/) · [Especificación OpenAPI](api/fuentes.openapi.json)

Las rutas del Worker devuelven JSON por código territorial. Las proyecciones aceptan `anio` y usan el año en curso en Argentina como valor predeterminado. Los códigos conservan sus ceros iniciales. [API del Worker](https://indec-territorio.mezequiel27.workers.dev/)

| Consulta | Ejemplo |
| --- | --- |
| Proyección de una provincia | [Córdoba, 2026](https://indec-territorio.mezequiel27.workers.dev/api/indec/provincias/14?anio=2026) |
| Proyección de un departamento | [Capital, Córdoba, 2026](https://indec-territorio.mezequiel27.workers.dev/api/indec/departamentos/14014?anio=2026) |
| Censo 2022 de una localidad | [Localidad de Córdoba](https://indec-territorio.mezequiel27.workers.dev/api/indec/localidades/14014010/censo-2022) |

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

## Referencias y licencias

- **INDEC.** Resultados definitivos del Censo 2022 y cartografía del Marco Geoestadístico Nacional. [Censo 2022](https://www.indec.gob.ar/ftp/cuadros/poblacion/censo2022_indicadores_demograficos.pdf) · [Geoservicios](https://www.indec.gob.ar/indec/web/Nivel4-Tema-1-16-188)
- **WorldPop.** Estimaciones de Bondarenko y colaboradores (2025), WorldPop Global2 R2025A v1, 100 m, Universidad de Southampton. [Conjunto de datos](https://doi.org/10.5258/SOTON/WP00839) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- **Georef.** Cartografía y códigos del IGN y del INDEC. [Fuentes de Georef](https://www.argentina.gob.ar/georef/fuentes-de-datos-utilizadas) · [Licencia](https://www.argentina.gob.ar/georef/condiciones-de-uso-y-licencia)
