import { poligonoGeoPackage } from './geopackage.js';

const georefBase = 'https://apis.datos.gob.ar/georef/api/v2.0/';
const worldPopBase = 'https://api.worldpop.org/v3/';
const indecBase = 'https://indec-territorio.mezequiel27.workers.dev/api/indec/';
const provinciasIgn = 'https://ide.ign.gob.ar/geoservicios/rest/services/servicio_fondos/MapServer/0/';
export const recursos = {
  provincias: 'provincias',
  departamentos: 'departamentos',
  localidades: 'localidades-censales'
};

const camposGeoref = {
  provincias: 'id,nombre,centroide',
  departamentos: 'id,nombre,centroide,provincia',
  'localidades-censales': 'id,nombre,centroide,provincia,departamento'
};
const fechaLocal = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Cordoba', year: 'numeric', month: '2-digit', day: '2-digit'
});
let catalogoWorldPop;
let provinciasWorldPop;

export function normalizarNombre(nombre) {
  return nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function crearUrl(base, recurso, parametros) {
  const url = new URL(recurso, base);
  url.search = new URLSearchParams(parametros);
  return url;
}

export function urlGeoref(recurso, parametros) {
  return crearUrl(georefBase, recurso, parametros);
}

async function solicitar(url, opciones) {
  const respuesta = await fetch(url, {
    ...opciones,
    signal: AbortSignal.any([AbortSignal.timeout(16000), ...(opciones?.signal ? [opciones.signal] : [])])
  });
  if (!respuesta.ok) {
    throw Object.assign(new Error(`${new URL(url).hostname} devolvió HTTP ${respuesta.status}`), {
      estado: respuesta.status
    });
  }
  return respuesta;
}

async function leerJson(url, opciones) {
  return (await solicitar(url, opciones)).json();
}

function georef(recurso, parametros) {
  return leerJson(urlGeoref(recurso, parametros));
}

async function listarGeoref(recurso) {
  const filas = [];
  const campos = camposGeoref[recurso];
  const clave = recurso.replace('-', '_');
  let total;
  do {
    const respuesta = await georef(recurso, { max: 5000, inicio: filas.length, campos });
    const pagina = respuesta[clave];
    total = respuesta.total;
    if (!Array.isArray(pagina) || !Number.isInteger(total) || (pagina.length === 0 && filas.length < total)) {
      throw new Error('Georef devolvió un listado incompleto');
    }
    filas.push(...pagina);
  } while (filas.length < total);
  return filas.map(({ id, nombre, centroide, provincia, departamento }) => ({
    id,
    nombre,
    latitud: centroide?.lat,
    longitud: centroide?.lon,
    provincia_id: provincia?.id,
    departamento_id: departamento?.id
  }));
}

export async function cargarCatalogoTerritorial() {
  const colecciones = await Promise.all(Object.values(recursos).map(listarGeoref));
  return Object.fromEntries(Object.keys(recursos).map((tipo, i) => [tipo, colecciones[i]]));
}

export async function cargarLimitesProvinciales() {
  const url = crearUrl(provinciasIgn, 'query', {
    f: 'geojson', where: '1=1', outFields: 'IN1,FNA', outSR: 4326,
    geometryPrecision: 4, maxAllowableOffset: 0.01
  });
  const { features } = await leerJson(url);
  return {
    type: 'FeatureCollection',
    features: features.map(({ geometry, properties }) => ({
      type: 'Feature', geometry, id: properties.IN1, properties: { nombre: properties.FNA }
    }))
  };
}

async function geometriaGeoref(nivel, id, signal) {
  const recurso = nivel === 'localidad' ? recursos.localidades : recursos.departamentos;
  const respuesta = await solicitar(urlGeoref(recurso, { formato: 'gpkg', id }), { signal });
  const archivo = await respuesta.arrayBuffer();
  signal.throwIfAborted();
  return poligonoGeoPackage(archivo, recurso, id);
}

function fechaActual() {
  const partes = fechaLocal.formatToParts(new Date());
  return ['year', 'month', 'day'].map(tipo => partes.find(p => p.type === tipo).value).join('-');
}

export async function cargarPoblacionIndec(nivel, id, signal) {
  const esCenso = nivel === 'localidad';
  const recurso = nivel === 'provincia' ? 'provincias' : 'departamentos';
  const anio = fechaActual().slice(0, 4);
  const url = esCenso
    ? new URL(`localidades/${id}/censo-2022`, indecBase)
    : crearUrl(indecBase, `${recurso}/${id}`, { anio });
  try {
    const datos = await leerJson(url, { signal });
    const habitantes = esCenso ? datos.habitantes_2022 : datos.habitantes_estimados;
    const fecha = esCenso ? datos.fecha_censo : datos.fecha_estimacion;
    const fechaEsperada = esCenso ? '2022-05-18' : `${anio}-07-01`;
    if (datos.id !== id || !Number.isSafeInteger(habitantes)
      || habitantes < 0 || fecha !== fechaEsperada) {
      throw new Error('Dato de población del INDEC inválido');
    }
    return { habitantes, fecha };
  } catch (error) {
    if (error.estado === 404) return null;
    throw error;
  }
}

async function periodoWorldPop() {
  catalogoWorldPop ??= leerJson(new URL('catalog', worldPopBase)).catch(error => {
    catalogoWorldPop = undefined;
    throw error;
  });
  const { years } = await catalogoWorldPop;
  if (!Array.isArray(years) || !years.length) {
    catalogoWorldPop = undefined;
    throw new Error('WorldPop no devolvió años disponibles');
  }
  const fecha = fechaActual();
  const anio = Number(fecha.slice(0, 4));
  const base = years.filter(a => a <= anio).at(-1) ?? years[0];
  const siguiente = years.find(a => a > base);
  if (siguiente && base <= anio && fecha !== `${base}-01-01`) {
    const inicio = Date.UTC(base, 0, 1);
    const fin = Date.UTC(siguiente, 0, 1);
    return { anios: [base, siguiente], fecha, fraccion: (Date.parse(fecha) - inicio) / (fin - inicio) };
  }
  return { anios: [base], fecha: `${base}-01-01`, fraccion: 0 };
}

async function poblacionProvincial(lugar, anios) {
  const clave = anios.join(',');
  if (provinciasWorldPop?.clave !== clave) {
    const url = crearUrl(worldPopBase, 'countries/ARG/units', { years: clave });
    const consulta = leerJson(url).catch(error => {
      if (provinciasWorldPop?.consulta === consulta) provinciasWorldPop = undefined;
      throw error;
    });
    provinciasWorldPop = { clave, consulta };
  }
  const { units } = await provinciasWorldPop.consulta;
  const nombres = { '02': 'ciudad de buenos aires', '94': 'tierra del fuego' };
  const nombre = nombres[lugar.id] ?? normalizarNombre(lugar.nombre);
  return units.find(u => normalizarNombre(u.name) === nombre);
}

export async function cargarPoblacion(nivel, lugar, signal) {
  const periodo = await periodoWorldPop();
  signal.throwIfAborted();
  let datos;
  if (nivel === 'provincia') {
    datos = await poblacionProvincial(lugar, periodo.anios);
  } else {
    const geojson = await geometriaGeoref(nivel, lugar.id, signal);
    if (!geojson) return null;
    try {
      datos = await leerJson(new URL('population', worldPopBase), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geojson, years: periodo.anios }),
        signal
      });
    } catch (error) {
      if ([400, 404, 413, 422].includes(error.estado)) return null;
      throw error;
    }
  }

  const [inicio, fin] = periodo.anios.map(anio => datos?.years?.find(d => d.data_year === anio)?.total_population);
  if (!Number.isFinite(inicio) || (periodo.anios.length > 1 && !Number.isFinite(fin))) return null;
  const poblacion = inicio + ((fin ?? inicio) - inicio) * periodo.fraccion;
  const superficie = datos.area_km2;
  return {
    poblacion: Math.round(poblacion),
    superficie,
    densidad: superficie > 0 ? poblacion / superficie : null,
    fecha: periodo.fecha
  };
}
