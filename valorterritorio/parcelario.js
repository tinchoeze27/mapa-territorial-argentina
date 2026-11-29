import { consultarParcelasArcgis, consultarWfs, leerJson } from './geoservicios.js';

const catastroCaba = 'https://datosabiertos-catastro-apis.buenosaires.gob.ar/catastro/';
const catastroMisiones = 'https://www.mapa.catastro.misiones.gov.ar/mapaCatastro/';
const wfsChaco = 'https://sit.chaco.gob.ar/geoserver/wfs';
const arcgisNeuquen = 'https://catastro.neuquen.gov.ar/nqn_ide/rest/services/IDE/Catastro/MapServer/4';
const arcgisRioNegro = 'https://mapasagencia.rionegro.gov.ar/server/rest/services/Hosted/PARCELARIO/FeatureServer/0';
const arcgisTierraDelFuego = 'https://catastro.aref.gob.ar/arcgis/rest/services/publica/TDF_DGC_wfs/MapServer/';
const wfsEntreRios = 'https://geoserver.ater.gob.ar/geoserver/sit_catastro/ows';

function esPoligono(geometria) {
  return ['Polygon', 'MultiPolygon'].includes(geometria?.type) && geometria.coordinates?.length > 0;
}

function numeroPositivo(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

async function consultarCaba({ lat, lon }, signal) {
  const consulta = new URL('parcela', catastroCaba);
  consulta.search = new URLSearchParams({ lat, lng: lon });
  const datos = await leerJson(consulta, signal);
  if (!datos?.smp) return [];
  const forma = new URL('geometria', catastroCaba);
  forma.search = new URLSearchParams({ smp: datos.smp, srid: '4326' });
  const { features } = await leerJson(forma, signal);
  const parcela = features?.find(feat => feat.properties?.codigo === datos.smp && esPoligono(feat.geometry));
  if (!parcela) return [];
  return [{
    nomenclatura: datos.smp,
    partida: datos.pdamatriz || null,
    superficie_m2: numeroPositivo(datos.superficie_total),
    direccion: datos.direccion || null,
    geometria: parcela.geometry,
    fuente: 'Catastro de la Ciudad de Buenos Aires',
    mapa: 'https://datosabiertos-apis.buenosaires.gob.ar/BA_Root/Documentacion?schema_name=catastro'
  }];
}

async function consultarMisiones({ lat, lon }, signal) {
  const url = new URL('info', catastroMisiones);
  url.search = new URLSearchParams({
    layersLocal: 'mapa:BaseCatastral_t', epsg: 'EPSG:4326', resolution: '1', x: lon, y: lat
  });
  const datos = await leerJson(url, signal);
  if (!Array.isArray(datos)) throw new Error('Catastro Misiones no devolvió información parcelaria.');
  const parcela = datos.find(dato => dato?.showFormat === 'WKTCCA' && dato.cca && dato.wkt);
  if (!parcela) return [];
  const { transformarPosgar98, wktToGeoJSON } = await import('./vendor/geometrias.js');
  const geometria = wktToGeoJSON(parcela.wkt);
  if (!esPoligono(geometria)) return [];
  if (Number(parcela.srid) === 22177) {
    const transformar = poligono => poligono.map(anillo => anillo.map(posicion => transformarPosgar98(posicion)));
    geometria.coordinates = geometria.type === 'Polygon' ? transformar(geometria.coordinates)
      : geometria.coordinates.map(transformar);
  } else if (Number(parcela.srid) !== 4326) {
    throw new Error('Catastro Misiones devolvió una proyección sin soporte.');
  }
  const partida = datos.find(dato => dato?.title === 'Información Parcelaria')?.rows?.[0]?.keyvalue?.partida;
  const plano = datos.find(dato => dato?.title === 'Plano')?.rows?.[0]?.keyvalue?.numero;
  return [{
    nomenclatura: String(parcela.cca),
    partida: partida || null,
    plano: plano || null,
    geometria,
    fuente: 'Dirección General de Catastro de Misiones',
    mapa: catastroMisiones
  }];
}

async function consultarEntreRios(punto, signal, radio) {
  const parcelas = await consultarWfs(wfsEntreRios, {
    nombre: 'sit_catastro:vwm_parcelario_base',
    propiedades: 'geom,departamento,partida,plano,estado'
  }, punto, signal, radio);
  return parcelas.filter(({ geometry }) => esPoligono(geometry)).map(({ geometry, properties }) => ({
    partida: properties.partida > 0 ? String(properties.partida) : null,
    codigo_departamento: properties.departamento != null ? String(properties.departamento) : null,
    plano: properties.plano > 0 ? String(properties.plano) : null,
    estado_catastral: properties.estado || null,
    geometria: geometry,
    fuente: 'ATER · Catastro de Entre Ríos',
    mapa: 'https://visor.ater.gob.ar/'
  }));
}

async function consultarChaco(punto, signal, radio) {
  const consultar = (clase, campo) => consultarWfs(wfsChaco, {
    nombre: 'BASE_DES_TERR:parcelario_' + clase + '_2021',
    propiedades: 'geom,' + campo
  }, punto, signal, radio);
  const urbanas = await consultar('urbano', 'ID_NOMENCL');
  const parcelas = urbanas.length ? urbanas : await consultar('rural', 'id_nomencl');
  return parcelas.filter(({ geometry, properties }) => esPoligono(geometry) && (properties.ID_NOMENCL || properties.id_nomencl))
    .map(({ geometry, properties }) => ({
      nomenclatura: properties.ID_NOMENCL || properties.id_nomencl,
      geometria: geometry,
      fuente: 'SIT Chaco · Parcelario 2021',
      mapa: 'https://sit.chaco.gob.ar/visualizador_baseterritorial'
    }));
}

async function consultarNeuquen(punto, signal, radio) {
  const campos = 'PAR_NOMENCLATURA,PAR_SUPERFICIE_MENSURA,PAR_VUB,FECHA_ACTUALIZACION,TIPO_PARCELA,VIGENCIA';
  const parcelas = await consultarParcelasArcgis(arcgisNeuquen + '/query', campos, punto, signal, radio);
  return parcelas.filter(({ geometry, properties }) => esPoligono(geometry) && properties.PAR_NOMENCLATURA)
    .map(({ geometry, properties: p }) => ({
      nomenclatura: p.PAR_NOMENCLATURA,
      superficie_m2: numeroPositivo(p.PAR_SUPERFICIE_MENSURA),
      valor_unitario_basico_ars_m2: p.TIPO_PARCELA === 'URBANA' && p.VIGENCIA === 'Vigente'
        ? numeroPositivo(p.PAR_VUB) : null,
      fecha_actualizacion: Number.isFinite(p.FECHA_ACTUALIZACION) && p.FECHA_ACTUALIZACION > 0
        ? new Date(p.FECHA_ACTUALIZACION).toISOString().slice(0, 10) : null,
      geometria: geometry,
      fuente: 'Catastro de Neuquén',
      mapa: 'https://dpc.neuquen.gov.ar/Home/ValuacionesFiscales'
    }));
}

async function consultarRioNegro(punto, signal, radio) {
  const parcelas = await consultarParcelasArcgis(arcgisRioNegro + '/query', 'cca,ara,und_ara', punto, signal, radio);
  return parcelas.filter(({ geometry, properties }) => esPoligono(geometry) && properties.cca)
    .map(({ geometry, properties: p }) => ({
      nomenclatura: p.cca,
      superficie_m2: p.und_ara === 'METRO CUADRADO' ? numeroPositivo(p.ara) : null,
      geometria: geometry,
      fuente: 'Agencia de Recaudación Tributaria de Río Negro',
      mapa: arcgisRioNegro
    }));
}

async function consultarTierraDelFuego(punto, signal) {
  const consultar = capa => consultarParcelasArcgis(arcgisTierraDelFuego + capa + '/query',
    'PARTIDA,PLANO,SUPERFICIE', punto, signal, 0, 'json');
  const urbanas = await consultar(2);
  const registros = urbanas.length ? urbanas : await consultar(5);
  if (!registros.length) return [];
  const { arcgisToGeoJSON } = await import('./vendor/geometrias.js');
  return registros.filter(({ geometry }) => geometry?.rings?.length).flatMap(({ geometry, attributes: p }) => {
    const geometria = arcgisToGeoJSON(geometry);
    if (!esPoligono(geometria)) return [];
    return [{
      partida: p.PARTIDA > 0 ? String(p.PARTIDA) : null,
      plano: p.PLANO || null,
      superficie_m2: urbanas.length ? numeroPositivo(p.SUPERFICIE) : null,
      geometria,
      fuente: 'AREF · Catastro de Tierra del Fuego',
      mapa: 'https://www.aref.gob.ar/sistema-de-informacion-geografica'
    }];
  });
}

export const catastrosAdicionales = {
  '02': consultarCaba,
  '22': consultarChaco,
  '30': consultarEntreRios,
  '54': consultarMisiones,
  '58': consultarNeuquen,
  '62': consultarRioNegro,
  '94': consultarTierraDelFuego
};
