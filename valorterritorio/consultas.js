import { urlGeoref } from '../fuentes.js';

const wfsIdecor = 'https://idecor-ws.mapascordoba.gob.ar/geoserver/idecor/wfs';
const resolucion = 'https://www.catastrocordoba.gob.ar/wp-content/uploads/2026/01/resolucion_23_2025_actualizacion_de_valores_de_la_tierra_2.pdf';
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

export const referenciasProvinciales = {
  '06': {
    nombre: 'Buenos Aires',
    texto: 'ARBA · Valuación fiscal por partido y partida',
    url: 'https://web.arba.gov.ar/consulta-de-valuaci%C3%B3n-fiscal-del-impuesto-inmobiliario'
  },
  '50': {
    nombre: 'Mendoza',
    texto: 'ATM · Mapas de valores del suelo',
    url: 'https://atm.mendoza.gov.ar/datos-de-interes/observatorio-de-valores/'
  },
  '02': {
    nombre: 'Ciudad de Buenos Aires',
    texto: 'AGIP · Valuación fiscal por partida',
    url: 'https://buenosaires.gob.ar/tramites/inmobiliarioabl-consulta-de-valuacion-fiscal-homogenea-vfh'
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

export async function buscarDirecciones(direccion, localidad, signal) {
  const { direcciones } = await leerJson(urlGeoref('direcciones', {
    direccion, localidad_censal: localidad, provincia: '14', max: 12
  }), signal);
  const porPunto = new Map();
  for (const resultado of direcciones) {
    const punto = parsearCoordenadas(resultado.ubicacion?.lat, resultado.ubicacion?.lon);
    if (punto && resultado.provincia?.id === '14') {
      porPunto.set(punto.lat + ',' + punto.lon, { ...punto, nombre: resultado.nomenclatura });
    }
  }
  return [...porPunto.values()];
}

async function consultarCapa(tipo, punto, signal, cercanas = false) {
  const capa = capas[tipo];
  // El SRS del punto debe indicarse en el filtro. Las capas usan EPSG:22174.
  const propiedad = '<ogc:PropertyName>geom</ogc:PropertyName>';
  const geometria = '<gml:Point srsName="EPSG:4326"><gml:coordinates>'
    + punto.lon + ',' + punto.lat + '</gml:coordinates></gml:Point>';
  const condicion = cercanas
    ? '<ogc:DWithin>' + propiedad + geometria + '<ogc:Distance units="m">30</ogc:Distance></ogc:DWithin>'
    : '<ogc:Intersects>' + propiedad + geometria + '</ogc:Intersects>';
  const filtro = '<ogc:Filter xmlns:ogc="http://www.opengis.net/ogc" xmlns:gml="http://www.opengis.net/gml">'
    + condicion + '</ogc:Filter>';
  const url = new URL(wfsIdecor);
  url.search = new URLSearchParams({
    service: 'WFS', version: '1.0.0', request: 'GetFeature', typeName: capa.nombre,
    srsName: 'EPSG:4326', outputFormat: 'application/json', maxFeatures: cercanas ? 20 : 8,
    propertyName: capa.propiedades, filter: filtro
  });
  const datos = await leerJson(url, signal);
  if (!Array.isArray(datos.features)) throw new Error('El geoservicio de IDECOR no devolvió una colección.');

  return datos.features.flatMap(({ geometry, properties }) => {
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
      estudio: 2025,
      vigencia_desde: '2026-01-01',
      fuente: 'IDECOR y Catastro Córdoba',
      mapa: capa.mapa,
      resolucion,
      geometria: geometry
    }];
  });
}

export async function consultarUbicacion(punto, { signal, direccionAproximada = false } = {}) {
  const { ubicacion: georef } = await leerJson(urlGeoref('ubicacion', punto), signal);
  const provincia = georef.provincia?.id ? georef.provincia : null;
  const ubicacion = {
    ...punto,
    provincia,
    departamento: georef.departamento?.nombre ?? null,
    gobierno_local: georef.gobierno_local?.nombre ?? null
  };
  if (provincia?.id !== '14') {
    return {
      estado: provincia ? 'sin_cobertura' : 'fuera_de_cobertura',
      ubicacion,
      resultados: [],
      referencia: referenciasProvinciales[provincia?.id] ?? null
    };
  }

  const urbanas = await consultarCapa('urbano', punto, signal);
  if (urbanas.length) return { estado: 'encontrado', ubicacion, resultados: urbanas };
  if (direccionAproximada) {
    const cercanas = await consultarCapa('urbano', punto, signal, true);
    if (cercanas.length) return { estado: 'parcelas_cercanas', ubicacion, resultados: cercanas };
  }
  const rurales = await consultarCapa('rural', punto, signal);
  return { estado: rurales.length ? 'encontrado' : 'sin_valor', ubicacion, resultados: rurales };
}
