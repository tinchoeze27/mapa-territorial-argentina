import { buscarDirecciones, consultarUbicacion, parsearCoordenadas } from '../consultas.js';

const rutaValores = '/api/valorterritorio';
const cors = { 'Access-Control-Allow-Origin': '*' };

function responder(datos, status = 200) {
  return Response.json(datos, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const ruta = url.pathname.replace(/\/$/, '');
    if (ruta !== rutaValores && ruta !== rutaValores + '/ubicacion') {
      return responder({ error: 'Ruta no encontrada.' }, 404);
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, OPTIONS' }
      });
    }
    if (request.method !== 'GET') return responder({ error: 'Usá GET para consultar el valor del suelo.' }, 405);

    if (ruta === rutaValores && !url.search) {
      return responder({
        fuente: 'IDECOR y Catastro Córdoba',
        cobertura: 'Córdoba',
        por_coordenadas: rutaValores + '/ubicacion?lat=-31.1137&lon=-64.4838',
        por_direccion: rutaValores + '/ubicacion?direccion=Buenos+Aires+100&localidad=Cordoba'
      });
    }

    const { signal } = request;
    const params = url.searchParams;
    const direccion = params.get('direccion')?.trim();
    const localidad = params.get('localidad')?.trim();

    try {
      if (params.has('direccion') || params.has('localidad')) {
        if (params.has('lat') || params.has('lon') || !direccion || !localidad || direccion.length > 160 || localidad.length > 100) {
          return responder({ error: 'Indicá direccion y localidad de Córdoba, o un par lat y lon.' }, 400);
        }
        const opciones = await buscarDirecciones(direccion, localidad, signal);
        if (!opciones.length) return responder({ estado: 'sin_direccion', direcciones: [] });
        if (opciones.length > 1) return responder({ estado: 'elegir_direccion', direcciones: opciones });
        const { lat, lon, nombre } = opciones[0];
        const datos = await consultarUbicacion({ lat, lon }, { signal, direccionAproximada: true });
        return responder({ ...datos, direccion: nombre, ubicacion_aproximada: true });
      }

      const punto = parsearCoordenadas(params.get('lat'), params.get('lon'));
      if (!punto) return responder({ error: 'Indicá lat y lon en grados decimales.' }, 400);
      return responder(await consultarUbicacion(punto, { signal }));
    } catch (error) {
      console.warn(error.message);
      return responder({ error: 'No se pudieron consultar las fuentes oficiales.' }, 502);
    }
  }
};
