import { cargarCatalogoTerritorial, normalizarNombre, recursos, urlGeoref } from '../fuentes.js';

(() => {
  const buscador = document.querySelector('#buscador-api');
  const campo = document.querySelector('#nombre-api');
  const estado = document.querySelector('#estado-busqueda-api');
  const resultados = document.querySelector('#resultados-busqueda-api');
  const maxResultados = 20;

  let indice;
  let revision = 0;

  function normalizar(nombre) {
    return normalizarNombre(nombre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  async function cargarIndice() {
    const { provincias, departamentos, localidades } = await cargarCatalogoTerritorial();
    const provinciaPorId = new Map(provincias.map(p => [p.id, p.nombre]));
    const departamentoPorId = new Map(departamentos.map(d => [d.id, d]));

    return [
      ...provincias.map(p => registro(p, 'provincias', p.id === '02' ? 'Ciudad autónoma' : 'Provincia')),
      ...departamentos.map(d => registro(d, 'departamentos', `Departamento · ${provinciaPorId.get(d.provincia_id)}`)),
      ...localidades.map(l => {
        const departamento = departamentoPorId.get(l.departamento_id);
        const provincia = provinciaPorId.get(l.provincia_id ?? departamento?.provincia_id);
        const contexto = [departamento?.nombre, provincia].filter(Boolean).join(', ');
        return registro(l, 'localidades', contexto ? `Localidad · ${contexto}` : 'Localidad');
      })
    ];
  }

  function registro({ id, nombre }, recurso, detalle) {
    return { id, nombre, detalle, clave: normalizar(nombre), url: urlGeoref(recursos[recurso], { id }).href };
  }

  function enlaceResultado({ nombre, detalle, url }) {
    const titulo = document.createElement('strong');
    titulo.textContent = nombre;
    const contexto = document.createElement('span');
    contexto.textContent = detalle;
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.append(titulo, contexto);
    const elemento = document.createElement('li');
    elemento.append(enlace);
    return elemento;
  }

  async function buscar() {
    const actual = ++revision;
    const consulta = normalizar(campo.value);
    resultados.replaceChildren();
    estado.textContent = '';
    if (!consulta) return;

    if (!indice) {
      estado.textContent = 'Cargando datos…';
      indice = cargarIndice().catch(error => {
        indice = undefined;
        throw error;
      });
    }

    try {
      const registros = await indice;
      if (actual !== revision) return;
      const exactos = [];
      const parciales = [];
      for (const fila of registros) {
        if (fila.clave === consulta || fila.id === consulta) exactos.push(fila);
        else if (fila.clave.includes(consulta)) parciales.push(fila);
      }

      const coincidencias = [...exactos, ...parciales];
      const visibles = coincidencias.slice(0, maxResultados);
      resultados.replaceChildren(...visibles.map(enlaceResultado));
      const total = coincidencias.length;
      if (!total) estado.textContent = 'Sin coincidencias.';
      else if (total === 1) estado.textContent = '1 coincidencia.';
      else if (total <= maxResultados) estado.textContent = `${total} coincidencias.`;
      else estado.textContent = `Se muestran ${maxResultados} de ${total} coincidencias. Escribí un nombre más específico.`;
    } catch {
      if (actual === revision) estado.textContent = 'No se pudieron cargar los datos. Volvé a escribir para reintentar.';
    }
  }

  campo.addEventListener('input', buscar);
  buscador.hidden = false;
})();
