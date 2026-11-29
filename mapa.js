import { cargarCatalogoTerritorial, cargarLimitesProvinciales, cargarPoblacion, cargarPoblacionIndec, normalizarNombre } from './fuentes.js';

const porId = id => document.getElementById(id);
const provincia = porId('provincia');
const departamento = crearCombo(porId('departamento'), 'Toda la provincia', () => {
  cargarLocalidades();
  actualizar();
});
const localidad = crearCombo(porId('localidad'), 'Todo el departamento', actualizar);
const estado = porId('estado');
const reintentar = porId('reintentar');

const textos = new Intl.Collator('es-AR');
const numero = new Intl.NumberFormat('es-AR');
const decimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeZone: 'UTC' });
const reducirMovimiento = matchMedia('(prefers-reduced-motion: reduce)');
const temaSistema = matchMedia('(prefers-color-scheme: dark)');
const raiz = document.documentElement;
const temaOscuro = () => raiz.dataset.tema === 'oscuro';
const niveles = { provincia: 'Provincia', departamento: 'Departamento', localidad: 'Localidad' };
const zoomPorNivel = { provincia: 7, departamento: 9, localidad: 13 };

let territorios;
let animacionFicha;
let solicitudPoblacion;
let solicitudIndec;
const estimaciones = new Map();

function crearCombo(entrada, etiquetaSinSeleccion, cambiar) {
  const menu = entrada.parentElement.querySelector('.menu-combo');
  const lista = menu.querySelector('ul');
  const sinResultados = menu.querySelector('.sin-resultados');
  const opcionVacia = { id: '', nombre: etiquetaSinSeleccion };
  let opciones = [];
  let visibles = [];
  let seleccionada = opcionVacia;
  let activa = -1;

  function marcar(indice) {
    lista.children[activa]?.setAttribute('aria-selected', 'false');
    activa = indice;
    const opcion = lista.children[indice];
    if (!opcion) {
      entrada.removeAttribute('aria-activedescendant');
      return;
    }
    opcion.setAttribute('aria-selected', 'true');
    entrada.setAttribute('aria-activedescendant', opcion.id);
    if (opcion.offsetTop < lista.scrollTop) lista.scrollTop = opcion.offsetTop;
    const final = opcion.offsetTop + opcion.offsetHeight;
    if (final > lista.scrollTop + lista.clientHeight) lista.scrollTop = final - lista.clientHeight;
  }

  function mostrar(texto) {
    const filtro = normalizarNombre(texto ?? '');
    visibles = filtro
      ? opciones.filter(opcion => opcion.busqueda.includes(filtro))
      : (seleccionada.id ? [opcionVacia, ...opciones] : opciones);
    const elementos = visibles.map((opcion, i) => {
      const li = document.createElement('li');
      li.id = `${entrada.id}-opcion-${opcion.id || 'todos'}`;
      li.dataset.indice = i;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      li.textContent = opcion.nombre;
      return li;
    });
    activa = -1;
    lista.replaceChildren(...elementos);
    lista.scrollTop = 0;
    sinResultados.hidden = visibles.length > 0;
    menu.hidden = false;
    entrada.setAttribute('aria-expanded', 'true');
    const idActivo = texto === undefined ? seleccionada.id : '';
    marcar(filtro ? 0 : visibles.findIndex(opcion => opcion.id === idActivo));
  }

  function cerrar() {
    menu.hidden = true;
    entrada.setAttribute('aria-expanded', 'false');
    entrada.removeAttribute('aria-activedescendant');
    entrada.value = seleccionada.id ? seleccionada.nombre : '';
  }

  function elegir(opcion) {
    const cambio = seleccionada.id !== opcion.id;
    seleccionada = opcion;
    cerrar();
    if (cambio) cambiar();
  }

  entrada.addEventListener('focus', () => {
    mostrar();
    entrada.select();
  });
  entrada.addEventListener('click', () => {
    if (menu.hidden) mostrar();
    if (entrada.value === seleccionada.nombre) entrada.select();
  });
  entrada.addEventListener('input', () => mostrar(entrada.value));
  entrada.addEventListener('blur', cerrar);
  entrada.addEventListener('keydown', evento => {
    if (evento.isComposing) return;
    switch (evento.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        evento.preventDefault();
        if (menu.hidden) mostrar();
        if (!visibles.length || evento.altKey) break;
        const siguiente = evento.key === 'ArrowDown'
          ? (activa + 1) % visibles.length
          : (activa <= 0 ? visibles.length - 1 : activa - 1);
        marcar(siguiente);
        break;
      }
      case 'Enter':
        if (!menu.hidden && visibles[activa]) {
          evento.preventDefault();
          elegir(visibles[activa]);
        }
        break;
      case 'Escape':
        if (!menu.hidden) {
          evento.preventDefault();
          cerrar();
        }
        break;
    }
  });
  lista.addEventListener('mousedown', evento => evento.preventDefault());
  lista.addEventListener('click', evento => {
    const opcion = evento.target.closest('[role="option"]');
    if (opcion) elegir(visibles[Number(opcion.dataset.indice)]);
  });

  return {
    get value() { return seleccionada.id; },
    cargar(filas, placeholder) {
      opciones = filas.map(({ id, nombre }) => ({ id, nombre, busqueda: normalizarNombre(nombre) }));
      seleccionada = opcionVacia;
      entrada.placeholder = placeholder;
      entrada.disabled = !opciones.length;
      cerrar();
    }
  };
}

function agrupar(filas, campo) {
  const grupos = new Map();
  for (const fila of filas) {
    const clave = fila[campo];
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(fila);
  }
  return grupos;
}

function opciones(campo, filas, etiqueta) {
  campo.replaceChildren(new Option(etiqueta, ''));
  for (const fila of filas) campo.add(new Option(fila.nombre, fila.id));
  campo.disabled = filas.length === 0;
}

function cargarDepartamentos() {
  const filas = territorios?.departamentosPorProvincia.get(provincia.value) ?? [];
  let etiqueta = 'Elegí primero una provincia';
  if (provincia.value) etiqueta = filas.length ? 'Buscá un departamento' : 'Sin departamentos';
  departamento.cargar(filas, etiqueta);
  cargarLocalidades();
}

function cargarLocalidades() {
  const filas = territorios?.localidadesPorDepartamento.get(departamento.value) ?? [];
  let etiqueta = 'Elegí primero un departamento';
  if (departamento.value) etiqueta = filas.length ? 'Buscá una localidad' : 'Sin localidades censales';
  localidad.cargar(filas, etiqueta);
}

function seleccion() {
  if (localidad.value) return ['localidad', territorios.localidades.get(localidad.value)];
  if (departamento.value) return ['departamento', territorios.departamentos.get(departamento.value)];
  if (provincia.value) return ['provincia', territorios.provincias.get(provincia.value)];
  return [null, null];
}

function inicializarMapa() {
  const aviso = porId('estado-mapa');
  const mostrarAviso = mensaje => {
    aviso.textContent = mensaje;
    aviso.hidden = !mensaje;
  };
  if (!globalThis.L) {
    mostrarAviso('No se pudo iniciar el mapa. Podés consultar las fichas y abrir el lugar en Google Maps.');
    return null;
  }

  const contenedor = porId('mapa');
  const mapa = L.map(contenedor, {
    zoomControl: false, scrollWheelZoom: false, fadeAnimation: false
  });
  const limites = L.latLngBounds([[-55.1, -74], [-21.6, -53.1]]);
  mapa.attributionControl.setPrefix(false);
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);

  let tilesCargados = 0;
  let tilesFallidos = 0;
  const base = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    keepBuffer: 3,
    updateWhenZooming: false,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  });
  base.on('loading', () => { tilesCargados = 0; tilesFallidos = 0; });
  base.on('tileload', () => { tilesCargados++; mostrarAviso(''); });
  base.on('tileerror', () => { tilesFallidos++; });
  base.on('load', () => {
    if (!tilesCargados && tilesFallidos) mostrarAviso('El mapa base requiere conexión.');
  });
  base.addTo(mapa);

  let provinciaActiva = '';
  let marcador;
  let movimiento;
  let revision = 0;

  function estiloProvincia(f, resaltada = false) {
    const activa = resaltada || f.id === provinciaActiva;
    const oscuro = temaOscuro();
    return {
      color: activa ? (oscuro ? '#a2e5d1' : '#075747') : (oscuro ? '#719a91' : '#317a6b'),
      fillColor: oscuro ? '#62b8a1' : '#4da891',
      weight: activa ? 2.2 : 1.2,
      fillOpacity: mapa.getZoom() >= 8 ? 0.035 : (activa ? 0.21 : 0.15)
    };
  }

  const provincias = L.geoJSON(null, {
    style: estiloProvincia,
    attribution: '<a href="https://www.ign.gob.ar/NuestrasActividades/InformacionGeoespacial/ServiciosOGC">IGN</a>',
    onEachFeature(f, capa) {
      const titulo = document.createElement('span');
      titulo.textContent = f.properties.nombre;
      capa.bindTooltip(titulo, { sticky: true });
      capa.on('mouseover', () => capa.setStyle(estiloProvincia(f, true)));
      capa.on('mouseout', () => provincias.resetStyle(capa));
      capa.on('click', () => {
        if (provincia.value === f.id || !territorios?.provincias.has(f.id)) return;
        provincia.value = f.id;
        cargarDepartamentos();
        actualizar();
      });
    }
  }).addTo(mapa);

  mapa.on('zoomend', () => {
    contenedor.classList.toggle('mapa-detallado', mapa.getZoom() >= 8);
    provincias.resetStyle();
  });

  function vistaNacional() {
    if (marcador) marcador.remove();
    mapa.fitBounds(limites, { padding: [25, 29], animate: false });
  }

  function esperarMapaBase() {
    if (!base.isLoading()) return;
    return new Promise(resolve => {
      function terminar() {
        clearTimeout(limite);
        base.off('load', terminar);
        resolve();
      }
      const limite = setTimeout(terminar, 350);
      base.once('load', terminar);
    });
  }

  function cambiarVista(cambiar, usarFundido) {
    const turno = ++revision;
    movimiento?.skipTransition();
    mapa.stop();
    const admiteFundido = usarFundido && !reducirMovimiento.matches
      && typeof document.startViewTransition === 'function'
      && contenedor.querySelector('.leaflet-tile-loaded');
    if (!admiteFundido) {
      cambiar();
      return;
    }

    const transicion = document.startViewTransition(() => {
      if (turno !== revision) return;
      cambiar();
      return esperarMapaBase();
    });
    movimiento = transicion;
    transicion.ready.catch(() => {});
    transicion.finished.catch(() => {}).finally(() => {
      if (movimiento === transicion) movimiento = null;
    });
  }

  vistaNacional();
  new ResizeObserver(() => mapa.invalidateSize({ pan: false })).observe(contenedor);

  cargarLimitesProvinciales()
    .then(datos => provincias.addData(datos))
    .catch(error => console.warn(error));

  return {
    actualizarTema() {
      provincias.resetStyle();
    },
    enfocar(nivel, lugar, punto) {
      const elegida = provincia.value;
      const centro = punto ? L.latLng(punto.latitud, punto.longitud) : null;
      const zoom = zoomPorNivel[nivel];
      const cerca = centro && zoom === mapa.getZoom() && mapa.getBounds().pad(-0.2).contains(centro);

      cambiarVista(() => {
        provinciaActiva = elegida;
        provincias.resetStyle();
        porId('ubicacion').textContent = lugar?.nombre ?? 'Argentina';
        if (!centro) {
          vistaNacional();
          return;
        }

        const etiqueta = document.createElement('span');
        etiqueta.textContent = lugar.nombre;
        if (!marcador) {
          marcador = L.marker(centro, {
            icon: L.divIcon({ className: 'punto-mapa', iconSize: [20, 20], iconAnchor: [10, 10] }),
            alt: 'Lugar seleccionado',
            title: 'Lugar seleccionado'
          }).bindTooltip(etiqueta, { direction: 'top', offset: [0, -10] });
        } else {
          marcador.setLatLng(centro).setTooltipContent(etiqueta);
        }
        marcador.addTo(mapa);

        if (cerca && !reducirMovimiento.matches) mapa.panTo(centro, { animate: true, duration: .45 });
        else mapa.setView(centro, zoom, { animate: false });
      }, !cerca);
    }
  };
}

function ficha(nivel, lugar, punto) {
  porId('ficha-nombre').textContent = lugar?.nombre ?? 'Argentina';
  porId('ficha-nivel').textContent = niveles[nivel] ?? 'Vista nacional';
  porId('cobertura').hidden = Boolean(lugar);
  porId('indicadores').hidden = !lugar;

  const jerarquia = porId('ficha-jerarquia');
  const padres = [];
  if (departamento.value && nivel === 'localidad') {
    padres.push(territorios.departamentos.get(departamento.value).nombre);
  }
  if (provincia.value && nivel !== 'provincia') {
    padres.push(territorios.provincias.get(provincia.value).nombre);
  }
  jerarquia.textContent = padres.join(' · ');
  jerarquia.hidden = !padres.length;
  if (!lugar) return;

  const enlace = porId('google-maps');
  enlace.hidden = !punto;
  if (!punto) return;
  const maps = new URL('https://www.google.com/maps/search/');
  maps.searchParams.set('api', '1');
  maps.searchParams.set('query', `${punto.latitud},${punto.longitud}`);
  enlace.href = maps.href;
}

function mostrarEstimacion(datos, mensaje = '', permitirReintento = false) {
  porId('poblacion-valor').textContent = datos ? numero.format(datos.poblacion) : '—';
  porId('densidad').textContent = datos?.densidad != null ? decimal.format(datos.densidad) + ' hab./km²' : '—';
  porId('superficie').textContent = Number.isFinite(datos?.superficie) ? decimal.format(datos.superficie) + ' km²' : '—';
  const time = porId('poblacion-fecha');
  time.parentElement.hidden = !datos;
  if (datos) {
    time.dateTime = datos.fecha;
    time.textContent = fecha.format(new Date(datos.fecha + 'T00:00:00Z'));
  }
  const aviso = porId('estado-estimacion');
  aviso.textContent = mensaje;
  aviso.hidden = !mensaje;
  porId('reintentar-estimacion').hidden = !permitirReintento;
}

async function actualizarEstimacion(nivel, lugar) {
  solicitudPoblacion?.abort();
  if (!lugar) return;
  solicitudPoblacion = new AbortController();
  const { signal } = solicitudPoblacion;
  const clave = `${nivel}:${lugar.id}`;
  try {
    if (!estimaciones.has(clave)) {
      mostrarEstimacion(null, 'Consultando WorldPop…');
      const datos = await cargarPoblacion(nivel, lugar, signal);
      if (signal.aborted) return;
      estimaciones.set(clave, datos);
    }
    const datos = estimaciones.get(clave);
    mostrarEstimacion(datos, datos ? '' : 'WorldPop no ofrece una estimación para esta área.');
  } catch (error) {
    if (signal.aborted) return;
    console.warn(error);
    mostrarEstimacion(null, 'No se pudo consultar la estimación.', true);
  }
}

async function actualizarEstimacionIndec(nivel, lugar) {
  solicitudIndec?.abort();
  const bloque = porId('estimacion-indec');
  bloque.hidden = !lugar;
  if (bloque.hidden) return;

  solicitudIndec = new AbortController();
  const { signal } = solicitudIndec;
  const esCenso = nivel === 'localidad';
  const fuente = porId('indec-fuente');
  fuente.textContent = esCenso ? 'INDEC · Censo 2022' : 'Proyección del INDEC';
  fuente.href = esCenso
    ? 'https://redatam.indec.gob.ar/'
    : 'https://www.indec.gob.ar/indec/web/Nivel3-Tema-2-24';
  porId('indec-universo').hidden = !esCenso;
  const valor = porId('indec-valor');
  const referencia = porId('indec-fecha');
  valor.textContent = 'Consultando…';
  referencia.hidden = true;
  try {
    const datos = await cargarPoblacionIndec(nivel, lugar.id, signal);
    if (signal.aborted) return;
    valor.textContent = datos ? numero.format(datos.habitantes) : 'Sin dato';
    if (datos) {
      referencia.dateTime = datos.fecha;
      referencia.textContent = fecha.format(new Date(datos.fecha + 'T00:00:00Z'));
      referencia.hidden = false;
    }
  } catch {
    if (!signal.aborted) valor.textContent = 'No disponible';
  }
}

function actualizar() {
  const [nivel, lugar] = seleccion();
  // Para la vista provincial de Tierra del Fuego, Ushuaia queda en la zona poblada.
  const centro = nivel === 'provincia' && lugar.id === '94'
    ? territorios.localidades.get('94015020') ?? lugar
    : lugar;
  const punto = Number.isFinite(centro?.latitud) && Number.isFinite(centro?.longitud) ? centro : null;
  ficha(nivel, lugar, punto);
  actualizarEstimacion(nivel, lugar);
  actualizarEstimacionIndec(nivel, lugar);
  if (mapa) mapa.enfocar(nivel, lugar, punto);
  else porId('ubicacion').textContent = lugar?.nombre ?? 'Argentina';
  animacionFicha?.cancel();
  if (!reducirMovimiento.matches) {
    animacionFicha = porId('ficha').animate(
      [{ opacity: .74 }, { opacity: 1 }],
      { duration: 180, easing: 'ease-out' }
    );
  }
}

async function cargarTerritorio() {
  estado.hidden = false;
  estado.textContent = 'Cargando datos territoriales…';
  reintentar.hidden = true;
  try {
    const datos = await cargarCatalogoTerritorial();
    for (const filas of Object.values(datos)) filas.sort((a, b) => textos.compare(a.nombre, b.nombre));
    territorios = {
      provincias: new Map(datos.provincias.map(fila => [fila.id, fila])),
      departamentos: new Map(datos.departamentos.map(fila => [fila.id, fila])),
      localidades: new Map(datos.localidades.map(fila => [fila.id, fila])),
      departamentosPorProvincia: agrupar(datos.departamentos, 'provincia_id'),
      localidadesPorDepartamento: agrupar(datos.localidades, 'departamento_id')
    };
    opciones(provincia, datos.provincias, 'Elegí una provincia');
    cargarDepartamentos();
    for (const [nombre, filas] of Object.entries(datos)) {
      porId('total-' + nombre).textContent = numero.format(filas.length);
    }
    estado.hidden = true;
  } catch (error) {
    console.error(error);
    estado.textContent = 'No se pudieron consultar los datos de Georef.';
    reintentar.hidden = false;
  }
}

const mapa = inicializarMapa();
const botonTema = porId('cambiar-tema');

function aplicarTema(oscuro) {
  raiz.dataset.tema = oscuro ? 'oscuro' : 'claro';
  botonTema.setAttribute('aria-pressed', String(oscuro));
  mapa?.actualizarTema();
}

aplicarTema(temaOscuro());
botonTema.addEventListener('click', () => {
  aplicarTema(!temaOscuro());
  raiz.dataset.temaManual = 'true';
  try { localStorage.setItem('mapa-territorial-tema', raiz.dataset.tema); } catch {}
});
temaSistema.addEventListener('change', evento => {
  if (!raiz.dataset.temaManual) aplicarTema(evento.matches);
});

provincia.addEventListener('change', () => { cargarDepartamentos(); actualizar(); });
porId('reiniciar').addEventListener('click', () => {
  provincia.value = '';
  cargarDepartamentos();
  actualizar();
});
reintentar.addEventListener('click', cargarTerritorio);
porId('reintentar-estimacion').addEventListener('click', () => actualizarEstimacion(...seleccion()));
cargarTerritorio();
