const fuente = 'https://tulugar.com/api/price-map/regions?country=argentina&locale=es&type=land';
const provincias = [
  ['02', 'CABA', 'ciudad-de-buenos-aires'],
  ['06', 'Buenos Aires', 'buenos-aires-provincia'],
  ['10', 'Catamarca', 'catamarca'],
  ['14', 'Córdoba', 'cordoba-provincia'],
  ['18', 'Corrientes', 'corrientes-provincia'],
  ['22', 'Chaco', 'chaco'],
  ['26', 'Chubut', 'chubut'],
  ['30', 'Entre Ríos', 'entre-rios'],
  ['34', 'Formosa', 'formosa'],
  ['38', 'Jujuy', 'jujuy'],
  ['42', 'La Pampa', 'la-pampa'],
  ['46', 'La Rioja', 'la-rioja'],
  ['50', 'Mendoza', 'mendoza-provincia'],
  ['54', 'Misiones', 'misiones'],
  ['58', 'Neuquén', 'neuquen-provincia'],
  ['62', 'Río Negro', 'rio-negro'],
  ['66', 'Salta', 'salta-provincia'],
  ['70', 'San Juan', 'san-juan-provincia'],
  ['74', 'San Luis', 'san-luis'],
  ['78', 'Santa Cruz', 'santa-cruz'],
  ['82', 'Santa Fe', 'santa-fe-provincia'],
  ['86', 'Santiago del Estero', 'santiago-del-estero'],
  ['90', 'Tucumán', 'tucuman'],
  ['94', 'Tierra del Fuego', 'tierra-del-fuego']
];

function responder(datos, estado, controlCache = 'no-store') {
  return Response.json(datos, {
    status: estado,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': controlCache
    }
  });
}

async function consultarPrecios() {
  const respuesta = await fetch(fuente, {
    headers: { Accept: 'application/json' },
    redirect: 'manual',
    signal: AbortSignal.timeout(10000)
  });
  if (!respuesta.ok) throw new Error(`TuLugar devolvió HTTP ${respuesta.status}`);
  const datos = await respuesta.json();
  if (!datos.available || datos.metric !== 'land_sale_ppsqm' || !Array.isArray(datos.regions)) {
    throw new Error('Respuesta no disponible para terrenos en venta');
  }

  const porSlug = new Map(datos.regions.map(region => [region.slug, region]));
  const filas = provincias.map(([id, nombre, slug]) => {
    const region = porSlug.get(slug);
    return {
      id,
      nombre,
      usd_m2: Number.isFinite(region?.value) && region.value > 0 ? region.value : null,
      avisos: Number.isSafeInteger(region?.count) && region.count > 0 ? region.count : null
    };
  });
  if (!filas.some(fila => fila.usd_m2 !== null)) throw new Error('La fuente no devolvió medianas provinciales');

  return {
    fuente: 'TuLugar',
    unidad: 'USD/m²',
    consultado_en: new Date().toISOString(),
    provincias: filas
  };
}

export default {
  async fetch(request, _env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/valorterritorio' && url.pathname !== '/api/valorterritorio/') {
      return responder({ error: 'Ruta no encontrada.' }, 404);
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS'
        }
      });
    }
    if (request.method !== 'GET') return responder({ error: 'Usá GET para consultar los precios.' }, 405);

    const claveCache = new Request(new URL('/api/valorterritorio', url));
    const cache = caches.default;
    const guardada = await cache.match(claveCache);
    if (guardada) return guardada;

    try {
      const datos = await consultarPrecios();
      const respuesta = responder(datos, 200, 'public, max-age=600, s-maxage=3600');
      ctx.waitUntil(cache.put(claveCache, respuesta.clone()));
      return respuesta;
    } catch (error) {
      console.warn(error.message);
      return responder({ error: 'No se pudieron consultar los precios de oferta.' }, 502);
    }
  }
};
