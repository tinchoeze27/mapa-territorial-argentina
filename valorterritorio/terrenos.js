import { cargarLimitesProvinciales, normalizarNombre } from '../fuentes.js';

const apiPrecios = 'https://valorterritorio.mezequiel27.workers.dev/api/valorterritorio';
const claveTema = 'mapa-territorial-tema';
const preferenciaTema = matchMedia('(prefers-color-scheme: dark)');
const movimientoReducido = matchMedia('(prefers-reduced-motion: reduce)');
const numero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const fecha = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Cordoba',
  dateStyle: 'short',
  timeStyle: 'short'
});
const porId = id => document.getElementById('terr-' + id);
const capas = new Map();
let provincias = new Map();
let seleccion = '14';
let mapa;
let paleta;

function leerPaleta() {
  const estilo = getComputedStyle(document.documentElement);
  const colores = ['bajo', 'medio', 'alto', 'superior', 'sin-dato'];
  return {
    precios: colores.map(rango => estilo.getPropertyValue('--precio-' + rango).trim()),
    borde: estilo.getPropertyValue('--limite-precio').trim(),
    bordeActivo: estilo.getPropertyValue('--limite-activo').trim()
  };
}

function aplicarTema(oscuro) {
  const boton = document.getElementById('tema-terrenos');
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
  boton.setAttribute('aria-pressed', String(oscuro));
  paleta = leerPaleta();
  pintarMapa();
}

function activarTema() {
  let temaManual = false;
  try { temaManual = ['claro', 'oscuro'].includes(localStorage.getItem(claveTema)); } catch {}
  aplicarTema(document.documentElement.dataset.tema === 'oscuro');
  document.getElementById('tema-terrenos').addEventListener('click', () => {
    const oscuro = document.documentElement.dataset.tema !== 'oscuro';
    temaManual = true;
    try { localStorage.setItem(claveTema, oscuro ? 'oscuro' : 'claro'); } catch {}
    aplicarTema(oscuro);
  });
  preferenciaTema.addEventListener('change', evento => {
    if (!temaManual) aplicarTema(evento.matches);
  });
}

function rangoPrecio(precio) {
  if (precio == null) return 4;
  if (precio < 40) return 0;
  if (precio < 80) return 1;
  if (precio < 150) return 2;
  return 3;
}

function precioConUnidad(precio) {
  return precio == null ? 'Sin referencia' : numero.format(precio) + ' USD/m²';
}

function pintarMapa() {
  for (const [id, capa] of capas) {
    const precio = provincias.get(id)?.usd_m2;
    const activa = id === seleccion && provincias.has(id);
    capa.setStyle({
      color: activa ? paleta.bordeActivo : paleta.borde,
      weight: activa ? 2.5 : 1,
      fillOpacity: .85,
      fillColor: paleta.precios[rangoPrecio(precio)]
    });
    if (activa) capa.bringToFront();
  }
}

function limitarGeometriaFueguina(provincia) {
  if (String(provincia.id) !== '94' || provincia.geometry.type !== 'MultiPolygon') return;
  // La cobertura de TuLugar abarca la Isla Grande y las islas cercanas.
  provincia.geometry.coordinates = provincia.geometry.coordinates.filter(([contorno]) =>
    contorno.every(([longitud, latitud]) =>
      longitud >= -69 && longitud <= -63.5 && latitud >= -56 && latitud <= -52
    )
  );
}

async function iniciarMapa() {
  try {
    const L = window.L;
    const limites = L.latLngBounds([[-55.1, -74], [-21.6, -53.1]]);
    mapa = L.map(porId('mapa'), {
      zoomControl: false, scrollWheelZoom: false, zoomSnap: .25, minZoom: 2, maxZoom: 11
    });
    const vistaNacional = () => mapa.fitBounds(limites, { padding: [18, 16], animate: false });
    vistaNacional();
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 11,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(mapa);
    mapa.attributionControl.setPrefix(false);
    mapa.attributionControl.addAttribution('<a href="https://www.ign.gob.ar/">IGN</a>');
    porId('vista').disabled = false;
    porId('vista').addEventListener('click', vistaNacional);

    const geometria = await cargarLimitesProvinciales();
    geometria.features.forEach(limitarGeometriaFueguina);
    L.geoJSON(geometria, {
      onEachFeature(provincia, capa) {
        const id = String(provincia.id).padStart(2, '0');
        capas.set(id, capa);
        capa.bindTooltip(() => {
          const etiqueta = document.createElement('span');
          const fila = provincias.get(id);
          etiqueta.textContent = fila ? fila.nombre + ' · ' + precioConUnidad(fila.usd_m2) : provincia.properties.nombre;
          return etiqueta;
        }, { sticky: true });
        capa.on('click', evento => {
          seleccionar(id, false);
          capa.openTooltip(evento.latlng);
        });
      }
    }).addTo(mapa);
    pintarMapa();
    porId('estado-mapa').hidden = true;
  } catch (error) {
    porId('estado-mapa').textContent = 'No se pudieron cargar los límites provinciales.';
    console.warn(error);
  }
}

function seleccionar(id, desdeTabla) {
  const fila = provincias.get(id);
  if (!fila) return;
  seleccion = id;
  porId('provincia').textContent = fila.nombre;
  porId('precio').textContent = precioConUnidad(fila.usd_m2);
  porId('avisos').textContent = fila.avisos == null
    ? 'Cantidad de avisos sin publicar'
    : numero.format(fila.avisos) + (fila.avisos === 1 ? ' aviso relevado' : ' avisos relevados');
  porId('ficha').hidden = false;
  for (const boton of porId('filas').querySelectorAll('button')) {
    boton.setAttribute('aria-pressed', String(boton.dataset.provincia === id));
  }
  pintarMapa();

  const capa = capas.get(id);
  if (desdeTabla && capa) {
    mapa.panInside(capa.getBounds().getCenter(), { padding: [24, 24], animate: !movimientoReducido.matches });
  }
}

function renderizarTabla() {
  const termino = normalizarNombre(porId('buscar').value);
  const orden = porId('orden').value;
  const filas = [...provincias.values()].filter(fila => {
    const nombres = fila.id === '02' ? 'CABA Ciudad Autónoma de Buenos Aires Capital Federal' : fila.nombre;
    return normalizarNombre(nombres).includes(termino);
  });
  filas.sort((a, b) => {
    if (orden !== 'nombre' && a.usd_m2 !== b.usd_m2) {
      if (a.usd_m2 == null) return 1;
      if (b.usd_m2 == null) return -1;
      return orden === 'mayor' ? b.usd_m2 - a.usd_m2 : a.usd_m2 - b.usd_m2;
    }
    return a.nombre.localeCompare(b.nombre, 'es-AR');
  });
  porId('filas').replaceChildren(...filas.map(fila => {
    const tr = document.createElement('tr');
    const nombre = tr.insertCell();
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.textContent = fila.nombre;
    boton.dataset.provincia = fila.id;
    boton.setAttribute('aria-pressed', String(fila.id === seleccion));
    boton.addEventListener('click', () => seleccionar(fila.id, true));
    nombre.append(boton);
    const precio = tr.insertCell();
    precio.textContent = fila.usd_m2 == null ? 'Sin referencia' : numero.format(fila.usd_m2);
    precio.classList.toggle('sin-referencia', fila.usd_m2 == null);
    tr.insertCell().textContent = fila.avisos == null ? '—' : numero.format(fila.avisos);
    return tr;
  }));
  porId('tabla').hidden = filas.length === 0;
  porId('tabla').scrollTop = 0;
  porId('estado').textContent = filas.length === 0 ? 'Sin coincidencias.' : '';
  porId('estado').hidden = filas.length > 0;
}

async function cargarPrecios() {
  const estado = porId('estado');
  estado.textContent = 'Consultando precios de oferta…';
  estado.hidden = false;
  porId('reintentar').hidden = true;

  try {
    const respuesta = await fetch(apiPrecios, { signal: AbortSignal.timeout(15000) });
    if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
    const datos = await respuesta.json();
    const cobertura = datos.provincias.filter(fila => fila.usd_m2 !== null).length;
    const fechaLocal = fecha.format(new Date(datos.consultado_en));
    provincias = new Map(datos.provincias.map(fila => [fila.id, fila]));

    porId('fecha').dateTime = datos.consultado_en;
    porId('fecha').textContent = fechaLocal;
    porId('fecha-contenedor').hidden = false;
    porId('cobertura').textContent = cobertura + ' de ' + provincias.size + ' con precio publicado';
    porId('cobertura').hidden = false;
    porId('filtros').hidden = false;
    renderizarTabla();
    seleccionar(seleccion, false);
  } catch (error) {
    estado.textContent = 'No se pudieron consultar los precios de oferta.';
    porId('reintentar').hidden = false;
    console.warn(error);
  }
}

activarTema();
porId('buscar').addEventListener('input', renderizarTabla);
porId('orden').addEventListener('change', renderizarTabla);
porId('reintentar').addEventListener('click', cargarPrecios);
iniciarMapa();
cargarPrecios();
