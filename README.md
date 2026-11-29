# Mapa territorial de Argentina

Mapa interactivo con población estimada, densidad y coordenadas de provincias, departamentos, partidos, comunas y localidades censales de Argentina. También permite consultar el valor del suelo y datos parcelarios por dirección o coordenadas.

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

La búsqueda por dirección o coordenadas está disponible para las **23 provincias y CABA**. Cada jurisdicción tiene un acceso oficial con los pasos para consultar la parcela o pedir la valuación. El mapa consulta los geoservicios públicos de **Buenos Aires, CABA, Chaco, Córdoba, Entre Ríos, Mendoza, Misiones, Neuquén, Río Negro, Salta, Tierra del Fuego y Tucumán**. Los datos disponibles dependen de la cobertura y de la fecha de actualización del organismo. [Portales de las 24 jurisdicciones](https://tinchoeze27.github.io/mapa-territorial-argentina/valorterritorio/#fuentes-provinciales) · [Valuación fiscal en ARBA](https://web.arba.gov.ar/consulta-de-valuaci%C3%B3n-fiscal-del-impuesto-inmobiliario) · [Mapas de valores de ATM Mendoza](https://atm.mendoza.gov.ar/datos-de-interes/observatorio-de-valores/)

En Córdoba, los valores del estudio 2025 tienen vigencia desde el 1 de enero de 2026. El valor urbano se publica en ARS/m² por parcela y su total se estima multiplicándolo por la superficie. El valor rural se publica en ARS/ha por celdas de 25 hectáreas. El total rural corresponde a la valuación de la tierra que publica Catastro para la parcela, cuando está disponible. La ficha muestra USD primero y ARS debajo, con la fecha de la cotización usada. [Mapa urbano](https://mapascordoba.gob.ar/viewer/mapa/614) · [Mapa rural](https://mapascordoba.gob.ar/viewer/mapa/615) · [Resolución 23/2025](https://www.catastrocordoba.gob.ar/wp-content/uploads/2026/01/resolucion_23_2025_actualizacion_de_valores_de_la_tierra_2.pdf)

En Tucumán, el geoservicio publica el valor de la tierra por padrón en ARS y omite su fecha de vigencia. En la ciudad de Salta, el mapa municipal de 2025 publica rangos de referencia en USD/m². La ficha muestra el rango publicado y su equivalente en ARS. [OMITUC](https://catastrotucuman.gov.ar/2025/12/01/omituc/) · [Mapa de diagnóstico de la ciudad de Salta](https://www.municipalidadsalta.gob.ar/idemsa.municipalidadsalta.gob.ar/visor/maps/diagnostico.html)

En Neuquén, el catastro publica un valor unitario básico por m² para algunas parcelas urbanas. La ficha lo muestra como un dato de base fiscal. La valuación final también depende de los coeficientes aplicables a cada terreno. [Ley 2217 de Catastro Provincial](https://dpc.neuquen.gov.ar/dpcasp/FORMS/LEY_2217_CATASTRO_PROVINCIAL.pdf)

### APIs de terrenos

| Fuente | Endpoint o capa | Datos consultados |
| --- | --- | --- |
| **Georef v2.0** | `GET /provincias`, `GET /direcciones` y `GET /ubicacion` | Lista de jurisdicciones, geocodificación de direcciones y datos de ubicación por coordenadas, incluida calle y altura cuando están disponibles. [Referencia de Georef](https://www.argentina.gob.ar/georef/referencia-completa-de-la-api) |
| **IDECOR y Catastro Córdoba · WFS** | `GetFeature` en `idecor:valor_tierra_urbana_2025`, `idecor:valor_tierra_rural_2025` e `idecor:parcelas` | Valor unitario urbano y rural, superficie de la parcela y valuación catastral de la tierra rural cuando está disponible. [Geoservicios de IDECOR](https://www.idecor.gob.ar/como-usar-datos-de-mapas-cordoba-con-servicios-wfs/) |
| **Catastro Tucumán · WFS** | `GetFeature` en `dgct:MEJ_OVI` | Padrón, geometría y valor de la tierra `VALORTIERRA`. [Geoservicios de Catastro Tucumán](https://catastrotucuman.gov.ar/gestiones/servicio-wms-wfs/) |
| **Municipalidad de Salta · WFS** | `GetFeature` en `public:codigolink_masvalorsuelo_ut_v1_2025` | Rango de referencia del suelo en USD/m² donde hay registros válidos dentro de la ciudad de Salta. [Geoservicios municipales](https://idemsa.municipalidadsalta.gob.ar/servicios.php) |
| **Geoportal Salta · WFS** | `GetFeature` en `geonode:fc_parcelas_v20` | Matrícula y geometría del catastro urbano y rural provincial. [Geoportal de Salta](https://geoportal.salta.gob.ar/) |
| **GeoARBA · WFS** | `GetFeature` en `idera:Parcela` | Partido y partida, nomenclatura, superficie y geometría en la provincia de Buenos Aires. [GeoARBA](https://arba.gov.ar/geoarba/inicio.asp) |
| **IDE Mendoza · ArcGIS REST** | `Parcelas_urbanas_de_{departamento}/FeatureServer/0/query` | Nomenclatura y geometría de parcelas urbanas en capas por departamento. [Catálogo de capas de IDE Mendoza](https://ide.mendoza.gov.ar/server/rest/services/Hosted) |
| **Catastro de Ciudad de Mendoza · ArcGIS REST** | `Catastro_público/FeatureServer/1/query` | Nomenclatura, domicilio catastral y geometría en Capital. [Capa de parcelario municipal](https://webgis.ciudaddemendoza.gob.ar/server/rest/services/Catastro_p%C3%BAblico/FeatureServer/1) |
| **Catastro de CABA** | `GET /catastro/parcela` y `GET /catastro/geometria` | Sección–manzana–parcela, partida matriz, superficie, domicilio y polígono. [API oficial de Catastro](https://datosabiertos-apis.buenosaires.gob.ar/BA_Root/Documentacion?schema_name=catastro) |
| **SIT Chaco · WFS** | `BASE_DES_TERR:parcelario_urbano_2021` y `BASE_DES_TERR:parcelario_rural_2021` | Nomenclatura y polígono de la base catastral de 2021, consultada en vivo. [Geoservicios SIT Chaco](https://sit.chaco.gob.ar/geoservicios) |
| **ATER Entre Ríos · WFS** | `sit_catastro:vwm_parcelario_base` | Partida, código de departamento, número de plano, estado de actualización y geometría. [Geoservicios y datos abiertos de ATER](https://www.ater.gov.ar/ater2/Catastro/visorabierto.asp) |
| **Catastro de Misiones** | `GET /mapaCatastro/info`, capa `mapa:BaseCatastral_t` | Nomenclatura, partida, plano si está disponible y polígono del visor. [Visor oficial de Misiones](https://www.mapa.catastro.misiones.gov.ar/mapaCatastro/) |
| **Catastro de Neuquén · ArcGIS REST** | `IDE/Catastro/MapServer/4/query` | Nomenclatura, superficie, geometría, fecha de actualización y valor unitario básico en parcelas urbanas vigentes cuando está informado. [Capa de parcelas](https://catastro.neuquen.gov.ar/nqn_ide/rest/services/IDE/Catastro/MapServer/4) |
| **Agencia de Recaudación de Río Negro · ArcGIS REST** | `Hosted/PARCELARIO/FeatureServer/0/query` | Nomenclatura, polígono y superficie si está expresada en m². [Capa parcelaria](https://mapasagencia.rionegro.gov.ar/server/rest/services/Hosted/PARCELARIO/FeatureServer/0) |
| **AREF Tierra del Fuego · ArcGIS REST** | `publica/TDF_DGC_wfs/MapServer`, capas 2 y 5 | Partida, plano y polígono urbano o rural, y superficie urbana. [Sistema de Información Geográfica de AREF](https://www.aref.gob.ar/sistema-de-informacion-geografica) |
| **BCRA · Estadísticas Cambiarias** | `GET /estadisticascambiarias/v1.0/Cotizaciones` | Última cotización publicada del dólar y su fecha para convertir los importes de ARS a USD. [Documentación de cotizaciones](https://estadisticas-cambiarias.bcra.apidocs.ar/operations/get-cotizaciones) |
| **Esri · ArcGIS World Geocoder** | `GET /reverseGeocode` | El navegador puede completar el domicilio aproximado si Georef no devuelve la altura. [Geocodificación inversa de Esri](https://developers.arcgis.com/rest/geocode/reverse-geocode/) |

La página consulta las fuentes desde el navegador. El Worker de Cloudflare comparte el módulo de consulta y publica una API JSON. [Módulo de consultas](valorterritorio/consultas.js) · [Código del Worker](valorterritorio/worker/index.js)

El encabezado muestra la última cotización del dólar publicada por el BCRA y la fecha a la que corresponde. [Cotizaciones por fecha](https://www.bcra.gob.ar/cotizaciones-por-fecha/)

### API pública de terrenos

`GET /api/valorterritorio` devuelve las 24 jurisdicciones con la cobertura y el acceso oficial de cada una. `GET /api/valorterritorio/ubicacion` acepta `lat` y `lon` en grados decimales, o `direccion` con `provincia` y `localidad` opcionales. Para direcciones, el código provincial predeterminado es `14` (Córdoba). En consultas por coordenadas, `cercanas=1` permite buscar parcelas cercanas en las fuentes compatibles.

| Consulta | Ejemplo ejecutable |
| --- | --- |
| Cobertura y rutas | [Índice de la API](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio) |
| Valor urbano por coordenadas | [Valle Hermoso, Córdoba](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?lat=-31.1137&lon=-64.4838) |
| Valor rural por coordenadas | [Departamento General San Martín, Córdoba](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?lat=-32.145&lon=-63.35) |
| Valor de la tierra por padrón | [San Miguel de Tucumán](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?lat=-26.8023589&lon=-65.2118239) |
| Rango de referencia | [Ciudad de Salta](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?lat=-24.7768&lon=-65.40125) |
| Valor unitario básico urbano | [Ciudad de Neuquén](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?lat=-38.9548&lon=-68.0601) |
| Nomenclatura y partida | [Posadas, Misiones](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?lat=-27.369&lon=-55.8934) |
| Parcelas por dirección | [Buenos Aires 100, Córdoba](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?direccion=Buenos%20Aires%20100&localidad=Cordoba&provincia=14) |
| Datos parcelarios | [La Plata, Buenos Aires](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?lat=-34.9205&lon=-57.9566) · [Luján de Cuyo, Mendoza](https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio/ubicacion?lat=-33.03423&lon=-68.878412) |

En la respuesta, `estado` indica qué datos encontró la consulta. `resultados` incluye la geometría y los importes que publica cada fuente. Los campos `monto` y `monto_usd` corresponden al valor unitario, `total_ars` y `total_usd` al total, y `rango_unitario` al rango publicado por la ciudad de Salta. `parcelas` devuelve los identificadores, atributos disponibles y límites de la parcela aunque la fuente solo publique datos catastrales. `tipo_cambio` contiene la cotización y su fecha. `referencia` indica cómo consultar el portal de la jurisdicción cuando corresponde. [Probar en Swagger](https://tinchoeze27.github.io/mapa-territorial-argentina/api/) · [Especificación OpenAPI](api/fuentes.openapi.json)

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
