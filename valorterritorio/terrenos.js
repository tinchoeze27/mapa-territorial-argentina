import { buscarDirecciones, consultarUbicacion, parsearCoordenadas, referenciasProvinciales } from './consultas.js';

const claveTema = 'mapa-territorial-tema';
const movimientoReducido = matchMedia('(prefers-reduced-motion: reduce)');
const numero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const fecha = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit'
});
const porId = id => document.getElementById('terr-' + id);
const L = window.L;
const estiloParcela = { color: '#168b70', weight: 2, fillOpacity: .19 };
const estiloActivo = { color: '#078e68', weight: 3, fillOpacity: .38 };
let mapa;
let parcelas;
let pin;
let consulta;

function activarTema() {
  const sistema = matchMedia('(prefers-color-scheme: dark)');
  const boton = document.getElementById('tema-terrenos');
  let temaManual = false;
  try { temaManual = ['claro', 'oscuro'].includes(localStorage.getItem(claveTema)); } catch {}

  function aplicar(oscuro) {
    document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
    boton.setAttribute('aria-pressed', String(oscuro));
  }

  aplicar(document.documentElement.dataset.tema === 'oscuro');
  boton.addEventListener('click', () => {
    const oscuro = document.documentElement.dataset.tema !== 'oscuro';
    temaManual = true;
    try { localStorage.setItem(claveTema, oscuro ? 'oscuro' : 'claro'); } catch {}
    aplicar(oscuro);
  });
  sistema.addEventListener('change', evento => {
    if (!temaManual) aplicar(evento.matches);
  });
}

function iniciarMapa() {
  mapa = L.map(porId('mapa'), { zoomControl: false, scrollWheelZoom: false, minZoom: 3, maxZoom: 19 });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(mapa);
  mapa.attributionControl.setPrefix(false);
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);

  const vistaCordoba = () => mapa.fitBounds([[-35.1, -65.8], [-29.5, -61.7]], { padding: [15, 15], animate: false });
  vistaCordoba();
  porId('vista').addEventListener('click', vistaCordoba);
  mapa.on('click', evento => {
    usarModo('coordenadas');
    buscarPunto({ lat: evento.latlng.lat, lon: evento.latlng.lng }, iniciarConsulta(), { desdeMapa: true });
  });
}

function usarModo(modo) {
  for (const opcion of ['direccion', 'coordenadas']) {
    const activa = opcion === modo;
    porId('modo-' + opcion).setAttribute('aria-pressed', String(activa));
    porId('form-' + opcion).hidden = !activa;
  }
}

function estado(texto) {
  const aviso = porId('estado');
  aviso.textContent = texto;
  aviso.hidden = !texto;
}

function estadoMapa(texto) {
  const aviso = porId('mensaje-mapa');
  aviso.textContent = texto;
  aviso.hidden = !texto;
}

function limpiarResultados() {
  porId('ficha').hidden = true;
  porId('referencia').hidden = true;
  for (const id of ['direcciones', 'parcelas']) {
    porId(id).replaceChildren();
    porId(id).hidden = true;
  }
  parcelas?.remove();
  pin?.remove();
  parcelas = null;
  pin = null;
  estadoMapa('');
}

function iniciarConsulta() {
  consulta?.abort();
  consulta = new AbortController();
  limpiarResultados();
  return consulta.signal;
}

function mostrarOpciones(lista, opciones, etiqueta, elegir, seleccionable = false) {
  const botones = opciones.map((opcion, indice) => {
    const li = document.createElement('li');
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.textContent = etiqueta(opcion, indice);
    if (seleccionable) boton.setAttribute('aria-pressed', 'false');
    boton.addEventListener('click', () => elegir(indice));
    li.append(boton);
    return li;
  });
  lista.replaceChildren(...botones);
  lista.hidden = botones.length === 0;
}

function tipoTerreno(resultado) {
  return resultado.tipo === 'urbano' ? 'Suelo urbano' : 'Suelo rural';
}

function precioTerreno(resultado) {
  return numero.format(resultado.monto) + ' ' + resultado.moneda + '/' + resultado.unidad;
}

function mostrarFicha(resultado, ubicacion, direccion) {
  const lugar = [ubicacion.gobierno_local || ubicacion.departamento, ubicacion.provincia.nombre]
    .filter((parte, indice, partes) => parte && partes.indexOf(parte) === indice).join(', ');
  const datos = [
    resultado.nomenclatura && 'Parcela ' + resultado.nomenclatura,
    Number.isFinite(resultado.superficie_m2) && numero.format(resultado.superficie_m2) + ' m² de terreno'
  ].filter(Boolean);

  porId('tipo').textContent = 'Valor unitario · ' + tipoTerreno(resultado);
  porId('precio').textContent = precioTerreno(resultado);
  porId('lugar').textContent = direccion ? direccion + ' · Ubicación aproximada' : lugar;
  porId('detalle').textContent = datos.join(' · ') || resultado.precision;
  porId('vigencia').textContent = 'Estudio ' + resultado.estudio + ' · Vigente desde el '
    + fecha.format(new Date(resultado.vigencia_desde));
  porId('visor-oficial').textContent = resultado.fuente;
  porId('visor-oficial').href = resultado.mapa;
  porId('resolucion').href = resultado.resolucion;
  porId('ficha').hidden = false;
  estadoMapa(tipoTerreno(resultado) + ' · ' + precioTerreno(resultado));
}

function mostrarResultados(datos, direccion) {
  const { resultados, ubicacion } = datos;
  if (!resultados.length) {
    const mensajes = {
      sin_cobertura: 'Todavía no hay consulta en línea para ' + ubicacion.provincia?.nombre + '.',
      fuera_de_cobertura: 'El punto está fuera de la cobertura de Georef.',
      sin_valor: 'La fuente no devolvió un valor para ese punto. Probá haciendo clic dentro de un terreno.'
    };
    estado(mensajes[datos.estado]);
    estadoMapa(mensajes[datos.estado]);
    if (datos.referencia) {
      const enlace = porId('referencia');
      enlace.href = datos.referencia.url;
      enlace.textContent = datos.referencia.texto;
      enlace.hidden = false;
    }
    return;
  }

  const capas = [];
  function seleccionar(indice) {
    for (const [i, capa] of capas.entries()) capa.setStyle(i === indice ? estiloActivo : estiloParcela);
    capas[indice].bringToFront();
    for (const [i, boton] of [...porId('parcelas').querySelectorAll('button')].entries()) {
      boton.setAttribute('aria-pressed', String(i === indice));
    }
    mostrarFicha(resultados[indice], ubicacion, direccion);
  }

  parcelas = L.layerGroup().addTo(mapa);
  for (const [indice, resultado] of resultados.entries()) {
    const capa = L.geoJSON(resultado.geometria, { style: estiloParcela, bubblingMouseEvents: false }).addTo(parcelas);
    capa.on('click', () => seleccionar(indice));
    const etiqueta = document.createElement('span');
    etiqueta.textContent = (resultado.nomenclatura ? 'Parcela ' + resultado.nomenclatura : tipoTerreno(resultado))
      + ' · ' + precioTerreno(resultado);
    capa.bindTooltip(etiqueta, { sticky: true, className: 'terr-mapa-tooltip' });
    capas.push(capa);
  }

  if (datos.estado === 'encontrado' && resultados.length === 1) {
    estado(direccion ? 'Verificá en el mapa qué terreno corresponde a la dirección.' : '');
    seleccionar(0);
    return;
  }

  const mensaje = datos.estado === 'parcelas_cercanas'
    ? 'El punto de la dirección es aproximado. Elegí la parcela en el mapa o en la lista.'
    : 'Hay más de un terreno en ese punto. Elegí el que querés consultar.';
  estado(mensaje);
  estadoMapa(mensaje);
  mostrarOpciones(porId('parcelas'), resultados, (resultado, indice) =>
    (resultado.nomenclatura ? 'Parcela ' + resultado.nomenclatura : tipoTerreno(resultado) + ' · Área ' + (indice + 1))
    + ' · ' + precioTerreno(resultado),
  seleccionar, true);
}

async function buscarPunto(punto, signal, { direccion, desdeMapa } = {}) {
  if (signal.aborted) return;
  const posicion = [punto.lat, punto.lon];
  porId('latitud').value = punto.lat.toFixed(7);
  porId('longitud').value = punto.lon.toFixed(7);
  pin = L.marker(posicion, {
    interactive: false,
    icon: L.divIcon({ className: 'terr-pin', iconSize: [15, 15], iconAnchor: [7.5, 7.5] })
  }).addTo(mapa);
  if (!desdeMapa || mapa.getZoom() < 16) {
    mapa.setView(posicion, Math.max(mapa.getZoom(), 17), { animate: !movimientoReducido.matches });
  }

  estado('Consultando las fuentes oficiales…');
  estadoMapa('Consultando valor del suelo…');
  try {
    const datos = await consultarUbicacion(punto, { signal, direccionAproximada: Boolean(direccion) });
    if (!signal.aborted) mostrarResultados(datos, direccion);
  } catch (error) {
    if (signal.aborted) return;
    const mensaje = 'No se pudo consultar el valor en las fuentes oficiales. Probá de nuevo.';
    estado(mensaje);
    estadoMapa(mensaje);
    console.warn(error);
  }
}

porId('form-coordenadas').addEventListener('submit', evento => {
  evento.preventDefault();
  const signal = iniciarConsulta();
  const punto = parsearCoordenadas(porId('latitud').value, porId('longitud').value);
  if (punto) buscarPunto(punto, signal);
  else estado('Ingresá una latitud y una longitud válidas en grados decimales.');
});

porId('form-direccion').addEventListener('submit', async evento => {
  evento.preventDefault();
  const signal = iniciarConsulta();
  const direccion = porId('direccion').value.trim();
  const localidad = porId('localidad').value.trim();
  if (!direccion || !localidad) {
    estado('Ingresá una dirección y una localidad de Córdoba.');
    return;
  }

  estado('Buscando la dirección en Georef…');
  try {
    const opciones = await buscarDirecciones(direccion, localidad, signal);
    if (signal.aborted) return;
    if (!opciones.length) {
      estado('No encontramos esa dirección. Revisá la localidad o ubicá el terreno en el mapa.');
      return;
    }
    function elegir(indice) {
      const { nombre, lat, lon } = opciones[indice];
      buscarPunto({ lat, lon }, iniciarConsulta(), { direccion: nombre });
    }
    if (opciones.length === 1) {
      elegir(0);
    } else {
      estado('Elegí la dirección que querés consultar.');
      mostrarOpciones(porId('direcciones'), opciones, opcion => opcion.nombre, elegir);
    }
  } catch (error) {
    if (signal.aborted) return;
    estado('No se pudo consultar la dirección en Georef. Probá de nuevo.');
    console.warn(error);
  }
});

for (const modo of ['direccion', 'coordenadas']) {
  porId('modo-' + modo).addEventListener('click', () => usarModo(modo));
}
for (const referencia of Object.values(referenciasProvinciales).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-AR'))) {
  const fila = document.createElement('li');
  const enlace = document.createElement('a');
  enlace.href = referencia.url;
  enlace.textContent = referencia.texto;
  fila.append(referencia.nombre + ' · ', enlace);
  porId('portales').append(fila);
}

activarTema();
iniciarMapa();
