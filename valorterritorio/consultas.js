import { urlGeoref } from '../fuentes.js';
import { referenciasProvinciales } from './referencias.js?v=2';

export { referenciasProvinciales };

const wfsIdecor = 'https://idecor-ws.mapascordoba.gob.ar/geoserver/idecor/wfs';
const wfsArba = 'https://geo.arba.gov.ar/geoserver/idera/wfs';
const wfsTucuman = 'https://mapas.catastrotucuman.gov.ar/geoserver/dgct/wfs';
const wfsSalta = 'https://geoportal.salta.gob.ar/geoserver/wfs';
const wfsCiudadSalta = 'https://geocloud.municipalidadsalta.gob.ar/geoserver/wfs';
const catastroMendoza = 'https://webgis.ciudaddemendoza.gob.ar/server/rest/services/Catastro_p%C3%BAblico/FeatureServer/1/query';
const ideMendoza = 'https://ide.mendoza.gov.ar/server/rest/services/Hosted/';
const cotizacionesBcra = 'https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones';
const resolucion = 'https://www.catastrocordoba.gob.ar/wp-content/uploads/2026/01/resolucion_23_2025_actualizacion_de_valores_de_la_tierra_2.pdf';
let cotizacionGuardada;
let vigenciaCotizacion = 0;
const capas = {
  urbano: {
    nombre: 'idecor:valor_tierra_urbana_2025',
    campo: 'vut_pesos',
    propiedades: 'geom,vut_pesos,nomenclatura,superficie_terreno',
    unidad: 'm²',
    precision: 'Parcela',
    mapa: 'https://mapascordoba.gob.ar/viewer/mapa/614'
  },
  rural: {
    nombre: 'idecor:valor_tierra_rural_2025',
    campo: 'vur_pesos',
    propiedades: 'geom,vur_pesos',
    unidad: 'ha',
    precision: 'Celda de 25 ha',
    mapa: 'https://mapascordoba.gob.ar/viewer/mapa/615'
  }
};

export function parsearCoordenadas(latitud, longitud) {
  function decimal(valor) {
    const texto = String(valor).trim();
    return /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(texto) ? Number(texto.replace(',', '.')) : NaN;
  }
  const lat = decimal(latitud);
  const lon = decimal(longitud);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

async function leerJson(url, signal) {
  const limite = AbortSignal.timeout(9000);
  const respuesta = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: signal ? AbortSignal.any([signal, limite]) : limite
  });
  if (!respuesta.ok) throw new Error(new URL(url).hostname + ' devolvió HTTP ' + respuesta.status);
  return respuesta.json();
}

export async function listarProvincias(signal) {
  const { provincias } = await leerJson(urlGeoref('provincias', {
    campos: 'id,nombre,centroide', max: 24, orden: 'nombre'
  }), signal);
  return provincias;
}

export async function buscarDirecciones(direccion, localidad, provincia, signal) {
  const { direcciones } = await leerJson(urlGeoref('direcciones', {
    direccion, ...(localidad && { localidad_censal: localidad }), provincia, max: 12
  }), signal);
  const porPunto = new Map();
  for (const resultado of direcciones) {
    const punto = parsearCoordenadas(resultado.ubicacion?.lat, resultado.ubicacion?.lon);
    if (punto && resultado.provincia?.id === provincia) {
      porPunto.set(punto.lat + ',' + punto.lon, { ...punto, nombre: resultado.nomenclatura });
    }
  }
  return [...porPunto.values()];
}

async function consultarWfs(servicio, capa, punto, signal, radio = 0) {
  // El SRS del punto debe indicarse en el filtro porque las capas pueden usar una proyección local.
  const propiedad = '<ogc:PropertyName>' + (capa.campoGeometria ?? 'geom') + '</ogc:PropertyName>';
  const geometria = '<gml:Point srsName="EPSG:4326"><gml:coordinates>'
    + punto.lon + ',' + punto.lat + '</gml:coordinates></gml:Point>';
  const condicion = radio
    ? '<ogc:DWithin>' + propiedad + geometria + '<ogc:Distance units="m">' + radio + '</ogc:Distance></ogc:DWithin>'
    : '<ogc:Intersects>' + propiedad + geometria + '</ogc:Intersects>';
  const filtro = '<ogc:Filter xmlns:ogc="http://www.opengis.net/ogc" xmlns:gml="http://www.opengis.net/gml">'
    + condicion + '</ogc:Filter>';
  const url = new URL(servicio);
  url.search = new URLSearchParams({
    service: 'WFS', version: '1.0.0', request: 'GetFeature', typeName: capa.nombre,
    srsName: 'EPSG:4326', outputFormat: 'application/json', maxFeatures: radio ? 20 : 8,
    propertyName: capa.propiedades, filter: filtro
  });
  const datos = await leerJson(url, signal);
  if (!Array.isArray(datos.features)) throw new Error(url.hostname + ' no devolvió una colección.');
  return datos.features;
}

async function consultarCapa(tipo, punto, signal, radio) {
  const capa = capas[tipo];
  const parcelas = await consultarWfs(wfsIdecor, capa, punto, signal, radio);
  return parcelas.flatMap(({ geometry, properties }) => {
    const monto = properties?.[capa.campo];
    if (!Number.isFinite(monto) || monto <= 0 || !['Polygon', 'MultiPolygon'].includes(geometry?.type)) return [];
    return [{
      tipo,
      monto,
      moneda: 'ARS',
      unidad: capa.unidad,
      precision: capa.precision,
      nomenclatura: properties.nomenclatura ?? null,
      superficie_m2: properties.superficie_terreno ?? null,
      total_ars: properties.superficie_terreno > 0 ? monto * properties.superficie_terreno : null,
      tipo_total: properties.superficie_terreno > 0 ? 'estimado' : null,
      estudio: 2025,
      vigencia_desde: '2026-01-01',
      fuente: 'IDECOR y Catastro Córdoba',
      mapa: capa.mapa,
      resolucion,
      geometria: geometry
    }];
  });
}

async function catastroCordobaRural(punto, signal) {
  const parcelas = await consultarWfs(wfsIdecor, {
    nombre: 'idecor:parcelas',
    propiedades: 'Nomenclatura,Superficie_Tierra_Rural,Valuacion_Tierra_Rural,vigencia_desde'
  }, punto, signal);
  if (parcelas.length !== 1) return {};
  const datos = parcelas[0].properties;
  const total = datos.Valuacion_Tierra_Rural;
  return {
    nomenclatura: datos.Nomenclatura,
    superficie_m2: datos.Superficie_Tierra_Rural > 0 ? datos.Superficie_Tierra_Rural : null,
    total_ars: total > 0 ? total : null,
    tipo_total: total > 0 ? 'avaluo_catastral' : null,
    vigencia_total: datos.vigencia_desde?.slice(0, 10) ?? null
  };
}

async function catastroBuenosAires(punto, signal, radio) {
  return (await consultarWfs(wfsArba, {
    nombre: 'idera:Parcela',
    propiedades: 'geom,pda,cca,ara1'
  }, punto, signal, radio)).map(({ geometry, properties }) => ({
    nomenclatura: properties.cca,
    partida: properties.pda,
    superficie_m2: properties.ara1,
    geometria: geometry,
    fuente: 'GeoARBA',
    mapa: 'https://arba.gov.ar/geoarba/inicio.asp'
  }));
}

async function consultarTierraTucuman(punto, signal, radio) {
  const parcelas = await consultarWfs(wfsTucuman, {
    nombre: 'dgct:MEJ_OVI',
    campoGeometria: 'GEOMETRY',
    propiedades: 'GEOMETRY,PADRON,VALORTIERRA'
  }, punto, signal, radio);

  return parcelas.flatMap(({ geometry, properties }) => {
    const total = properties?.VALORTIERRA;
    if (!Number.isFinite(total) || total <= 0 || !['Polygon', 'MultiPolygon'].includes(geometry?.type)) return [];
    return [{
      tipo: 'catastral',
      monto: null,
      moneda: 'ARS',
      unidad: null,
      precision: 'Parcela',
      padron: properties.PADRON != null ? String(properties.PADRON) : null,
      total_ars: total,
      tipo_total: 'avaluo_catastral',
      fuente: 'Geoservicio de Catastro Tucumán',
      mapa: referenciasProvinciales['90'].url,
      geometria: geometry
    }];
  });
}

async function consultarTucuman(ubicacion, { signal, direccionAproximada }) {
  const { lat, lon } = ubicacion;
  const referencia = referenciasProvinciales['90'];
  try {
    const exactas = await consultarTierraTucuman({ lat, lon }, signal);
    if (exactas.length) {
      return { estado: 'encontrado', ubicacion, referencia, ...await convertirValores(exactas, signal) };
    }
    const cercanas = direccionAproximada ? await consultarTierraTucuman({ lat, lon }, signal, 25) : [];
    if (cercanas.length) {
      return { estado: 'parcelas_cercanas', ubicacion, referencia, ...await convertirValores(cercanas, signal) };
    }
    return { estado: 'sin_valor', ubicacion, referencia, resultados: [] };
  } catch (error) {
    if (signal?.aborted) throw error;
    console.warn(error.message);
    return { estado: 'fuente_no_disponible', ubicacion, referencia, resultados: [] };
  }
}

async function catastroSalta(punto, signal, radio) {
  const parcelas = await consultarWfs(wfsSalta, {
    nombre: 'geonode:fc_parcelas_v20',
    propiedades: 'geom,catastro'
  }, punto, signal, radio);
  return parcelas.filter(({ geometry, properties }) => geometry && properties?.catastro > 0)
    .map(({ geometry, properties }) => ({
      matricula: String(properties.catastro),
      geometria: geometry,
      fuente: 'Geoportal de Salta',
      mapa: 'https://geoportal.salta.gob.ar/'
    }));
}

async function consultarValoresCiudadSalta(punto, signal) {
  const zonas = await consultarWfs(wfsCiudadSalta, {
    nombre: 'public:codigolink_masvalorsuelo_ut_v1_2025',
    propiedades: 'geom,Valor_Rang'
  }, punto, signal);
  const resultados = new Map();
  for (const { geometry, properties } of zonas) {
    // Leer la etiqueta que publica el mapa. Los campos numéricos pueden discrepar de la etiqueta.
    const rango = properties?.Valor_Rang?.match(/^\s*(?:>\s*(\d+)|(\d+)\s*-\s*(\d+))\s+USD\/m2\s*$/i);
    if (!rango || !['Polygon', 'MultiPolygon'].includes(geometry?.type)) continue;
    const minimo_usd = Number(rango[1] ?? rango[2]);
    const maximo_usd = rango[3] == null ? null : Number(rango[3]);
    if (minimo_usd <= 0 || (maximo_usd != null && maximo_usd < minimo_usd)) continue;
    const clave = JSON.stringify([minimo_usd, maximo_usd, geometry]);
    resultados.set(clave, {
      tipo: 'rango_referencia',
      monto: null,
      moneda: 'USD',
      unidad: 'm²',
      precision: 'Referencia municipal',
      rango_unitario: { minimo_usd, maximo_usd },
      total_ars: null,
      tipo_total: null,
      estudio: 2025,
      fuente: 'Municipalidad de Salta · Mapa de diagnóstico',
      mapa: 'https://www.municipalidadsalta.gob.ar/idemsa.municipalidadsalta.gob.ar/visor/maps/diagnostico.html',
      geometria: geometry
    });
  }
  return [...resultados.values()];
}

async function consultarParcelasArcgis(servicio, campos, punto, signal, radio) {
  const url = new URL(servicio);
  url.search = new URLSearchParams({
    geometry: punto.lon + ',' + punto.lat,
    geometryType: 'esriGeometryPoint',
    inSR: 4326, outSR: 4326, spatialRel: 'esriSpatialRelIntersects',
    outFields: campos, returnGeometry: true, f: 'geojson',
    resultRecordCount: 20, ...(radio && { distance: radio, units: 'esriSRUnit_Meter' })
  });
  const datos = await leerJson(url, signal);
  if (!Array.isArray(datos.features)) throw new Error(url.hostname + ' no devolvió una colección.');
  return datos.features;
}

async function catastroMendozaPorDepartamento(punto, signal, radio, departamento) {
  if (departamento === 'Capital') {
    const municipales = await consultarParcelasArcgis(catastroMendoza, 'par_nomenclatura,calle,numero', punto, signal, radio)
      .catch(() => []);
    if (municipales.length) return municipales.map(({ geometry, properties }) => ({
      nomenclatura: properties.par_nomenclatura,
      direccion: [properties.calle, properties.numero > 0 ? properties.numero : null].filter(Boolean).join(' '),
      geometria: geometry,
      fuente: 'Catastro de la Ciudad de Mendoza',
      mapa: 'https://geoportalciudadano.ciudaddemendoza.gob.ar/'
    }));
  }

  const nombre = departamento === 'Malargüe' ? 'Malargue' : departamento.replaceAll(' ', '_');
  const servicio = ideMendoza + encodeURIComponent('Parcelas_urbanas_de_' + nombre) + '/FeatureServer/0';
  const provinciales = await consultarParcelasArcgis(servicio + '/query', 'nomencla', punto, signal, radio);
  return provinciales.map(({ geometry, properties }) => ({
    nomenclatura: properties.nomencla,
    geometria: geometry,
    fuente: 'IDE Mendoza · Parcelario urbano',
    mapa: servicio
  }));
}

export async function buscarDomicilioAproximado(punto, signal) {
  const url = new URL('https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode');
  url.search = new URLSearchParams({
    location: punto.lon + ',' + punto.lat, f: 'json', langCode: 'es',
    featureTypes: 'PointAddress,StreetAddress,StreetName', forStorage: 'false'
  });
  const { address } = await leerJson(url, signal);
  if (address?.CountryCode !== 'ARG') return null;
  return address.ShortLabel || address.Address || null;
}

export async function consultarCotizacion(signal) {
  if (Date.now() < vigenciaCotizacion) return cotizacionGuardada;
  const { results } = await leerJson(cotizacionesBcra, signal);
  const monto = results?.detalle?.find(moneda => moneda.codigoMoneda === 'USD')?.tipoCotizacion;
  if (!Number.isFinite(monto) || monto <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(results.fecha)) return null;
  cotizacionGuardada = { fuente: 'BCRA', fecha: results.fecha, ars_por_usd: monto };
  vigenciaCotizacion = Date.now() + 15 * 60 * 1000;
  return cotizacionGuardada;
}

async function convertirValores(resultados, signal) {
  const tipo_cambio = await consultarCotizacion(signal).catch(() => null);
  return {
    tipo_cambio,
    resultados: resultados.map(resultado => ({
      ...resultado,
      monto_usd: tipo_cambio && resultado.monto != null ? resultado.monto / tipo_cambio.ars_por_usd : null,
      total_usd: tipo_cambio && resultado.total_ars != null ? resultado.total_ars / tipo_cambio.ars_por_usd : null,
      ...(resultado.rango_unitario && {
        rango_unitario: {
          ...resultado.rango_unitario,
          minimo_ars: tipo_cambio ? resultado.rango_unitario.minimo_usd * tipo_cambio.ars_por_usd : null,
          maximo_ars: tipo_cambio && resultado.rango_unitario.maximo_usd != null
            ? resultado.rango_unitario.maximo_usd * tipo_cambio.ars_por_usd : null
        }
      })
    }))
  };
}

export async function consultarUbicacion(punto, { signal, direccionAproximada = false } = {}) {
  const { ubicacion: georef } = await leerJson(urlGeoref('ubicacion', {
    ...punto,
    campos: 'provincia.id,provincia.nombre,departamento.nombre,gobierno_local.nombre,calle.nombre,calle.altura'
  }), signal);
  const provincia = georef.provincia?.id ? georef.provincia : null;
  const ubicacion = {
    ...punto,
    provincia,
    departamento: georef.departamento?.nombre ?? null,
    gobierno_local: georef.gobierno_local?.nombre ?? null,
    calle: georef.calle?.nombre ?? null,
    altura: georef.calle?.altura > 0 ? georef.calle.altura : null
  };
  if (provincia?.id === '90') {
    return consultarTucuman(ubicacion, { signal, direccionAproximada });
  }
  if (provincia?.id === '66' && ubicacion.gobierno_local === 'Salta') {
    const rangos = await consultarValoresCiudadSalta(punto, signal).catch(error => {
      if (signal?.aborted) throw error;
      console.warn(error.message);
      return [];
    });
    if (rangos.length) return { estado: 'encontrado', ubicacion, ...await convertirValores(rangos, signal) };
  }
  if (provincia?.id !== '14') {
    const obtenerCatastro = provincia?.id === '06' ? catastroBuenosAires
      : provincia?.id === '66' ? catastroSalta
      : provincia?.id === '50' && ubicacion.departamento ? catastroMendozaPorDepartamento
        : null;
    let parcelas = obtenerCatastro ? await obtenerCatastro(punto, signal, 0, ubicacion.departamento).catch(() => null) : [];
    const cercanas = obtenerCatastro && direccionAproximada && parcelas?.length === 0;
    if (cercanas) parcelas = await obtenerCatastro(punto, signal, 25, ubicacion.departamento).catch(() => null);
    return {
      estado: parcelas?.length ? (cercanas ? 'catastro_cercano' : 'solo_catastro')
        : provincia ? 'sin_cobertura' : 'fuera_de_cobertura',
      ubicacion,
      resultados: [],
      parcelas: parcelas ?? [],
      catastro_no_disponible: parcelas === null,
      referencia: referenciasProvinciales[provincia?.id] ?? null
    };
  }

  const urbanas = await consultarCapa('urbano', punto, signal);
  if (urbanas.length) return { estado: 'encontrado', ubicacion, ...await convertirValores(urbanas, signal) };
  const cercanas = direccionAproximada ? await consultarCapa('urbano', punto, signal, 30) : [];
  if (cercanas.length) {
    return { estado: 'parcelas_cercanas', ubicacion, ...await convertirValores(cercanas, signal) };
  }
  const rurales = await consultarCapa('rural', punto, signal);
  if (rurales.length) {
    const catastro = await catastroCordobaRural(punto, signal).catch(() => ({}));
    const resultados = rurales.map(resultado => ({ ...resultado, ...catastro }));
    return { estado: 'encontrado', ubicacion, ...await convertirValores(resultados, signal) };
  }
  return { estado: 'sin_valor', ubicacion, resultados: [] };
}
