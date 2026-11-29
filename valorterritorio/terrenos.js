import {
  buscarDirecciones, buscarDomicilioAproximado, consultarCotizacion, consultarUbicacion,
  listarProvincias, parsearCoordenadas, referenciasProvinciales
} from './consultas.js?v=2';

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
const provincias = new Map([['14', { centroide: { lat: -32.14, lon: -63.80 } }]]);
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
  mapa = L.map(porId('mapa'), { zoomControl: false, wheelPxPerZoomLevel: 80, minZoom: 3, maxZoom: 19 });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(mapa);
  mapa.attributionControl.setPrefix(false);
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);

  vistaProvincial();
  porId('vista').addEventListener('click', vistaProvincial);
  mapa.on('click', evento => {
    usarModo('coordenadas');
    buscarPunto({ lat: evento.latlng.lat, lon: evento.latlng.lng }, iniciarConsulta(), { desdeMapa: true });
  });
}

function vistaProvincial() {
  const id = porId('provincia').value;
  const { lat, lon } = provincias.get(id).centroide;
  const zoom = id === '02' ? 12 : id === '06' || id === '94' ? 6 : 7;
  mapa.setView([lat, lon], zoom, { animate: false });
}

async function cargarProvincias() {
  try {
    const territorios = await listarProvincias();
    const select = porId('provincia');
    const elegida = select.value;
    for (const provincia of territorios) provincias.set(provincia.id, provincia);
    select.replaceChildren(...territorios.map(provincia =>
      new Option(provincia.id === '02' ? 'Ciudad Autónoma de Buenos Aires' : provincia.nombre, provincia.id)
    ));
    select.value = elegida;
  } catch (error) {
    console.warn(error);
    if (!consulta) estado('No se pudo cargar el listado de provincias.');
  }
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
  for (const id of ['detalle', 'valores', 'vigencia', 'cotizacion', 'visor-oficial', 'resolucion']) porId(id).hidden = true;
  for (const id of ['direcciones', 'parcelas']) {
    porId(id).replaceChildren();
    porId(id).hidden = true;
  }
  parcelas?.remove();
  pin?.remove();
  parcelas = null;
  pin = null;
  estado('');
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

function importes(montoArs, montoUsd, unidad = '') {
  if (montoArs == null) return [];
  const pesos = numero.format(montoArs) + ' ARS' + unidad;
  if (montoUsd == null) return [pesos];
  return [numero.format(montoUsd) + ' USD' + unidad, pesos];
}

function precioTerreno(resultado) {
  return importes(resultado.monto, resultado.monto_usd, '/' + resultado.unidad).join(' · ');
}

function escribir(id, texto) {
  const elemento = porId(id);
  elemento.textContent = texto;
  elemento.hidden = !texto;
}

function escribirImportes(id, [principal = 'Sin valor publicado', secundario = '']) {
  // Las páginas anteriores pueden seguir en la caché del navegador.
  const idSecundario = porId(id + '-secundario') ? id + '-secundario' : id + '-usd';
  escribir(id, principal);
  escribir(idSecundario, secundario);
}

function equivalenciaDolar(cotizacion) {
  return '1 USD = ' + numero.format(cotizacion.ars_por_usd) + ' ARS';
}

function mostrarCotizacion(cotizacion) {
  const publicacion = porId('dolar-fecha');
  if (!publicacion) return;
  escribir('dolar-valor', equivalenciaDolar(cotizacion));
  publicacion.dateTime = cotizacion.fecha;
  publicacion.textContent = fecha.format(new Date(cotizacion.fecha));
  porId('dolar-publicacion').hidden = false;
}

async function cargarCotizacion() {
  const cotizacion = await consultarCotizacion().catch(() => null);
  if (cotizacion) mostrarCotizacion(cotizacion);
  else if (!porId('dolar-fecha').dateTime) escribir('dolar-valor', 'Cotización no disponible');
}

function mostrarUbicacion(ubicacion, direccion) {
  const lugar = nombreLugar(ubicacion);
  const calle = [ubicacion.calle, ubicacion.altura].filter(Boolean).join(' ');
  const coordenadas = ubicacion.lat.toFixed(6) + ', ' + ubicacion.lon.toFixed(6);
  const google = new URL('https://www.google.com/maps/search/');
  google.search = new URLSearchParams({ api: '1', query: coordenadas });
  escribir('tipo', 'Terreno consultado');
  escribir('lugar', direccion || (calle ? [calle, lugar].filter(Boolean).join(', ') : lugar || 'Ubicación seleccionada'));
  if (direccion || calle) porId('lugar').append(' · Domicilio aproximado');
  escribir('coordenadas', 'Latitud ' + ubicacion.lat.toFixed(6) + ' · Longitud ' + ubicacion.lon.toFixed(6));
  porId('google').href = google;
  porId('ficha').hidden = false;
}

function nombreLugar(ubicacion) {
  return [...new Set([ubicacion.gobierno_local || ubicacion.departamento, ubicacion.provincia?.nombre])]
    .filter(Boolean).join(', ');
}

function mostrarFuente(registro) {
  if (!registro.mapa) return;
  const enlace = porId('visor-oficial');
  enlace.textContent = registro.fuente;
  enlace.href = registro.mapa;
  enlace.hidden = false;
}

function mostrarFicha(resultado, tipoCambio) {
  const datos = [
    resultado.nomenclatura && 'Parcela ' + resultado.nomenclatura,
    Number.isFinite(resultado.superficie_m2) && numero.format(resultado.superficie_m2) + ' m² de terreno'
  ].filter(Boolean);

  escribir('tipo', tipoTerreno(resultado));
  escribir('detalle', datos.join(' · ') || resultado.precision);
  if (resultado.tipo === 'rural' && datos.length) porId('detalle').append(' · Valor unitario de una celda de 25 ha');
  porId('valores').hidden = false;
  escribirImportes('precio', importes(resultado.monto, resultado.monto_usd, '/' + resultado.unidad));
  const catastral = resultado.tipo_total === 'avaluo_catastral';
  escribir('titulo-total', catastral ? 'Valuación catastral del terreno' : 'Total estimado del terreno');
  escribirImportes('total', importes(resultado.total_ars, resultado.total_usd));
  escribir('formula', catastral
    ? 'Valor de tierra informado por Catastro' + (resultado.vigencia_total ? ' · Vigente desde el '
      + fecha.format(new Date(resultado.vigencia_total)) : '')
    : resultado.total_ars != null ? 'Valor unitario × superficie de la parcela' : '');
  escribir('vigencia', 'Valor unitario · Estudio ' + resultado.estudio + ' · Vigente desde el '
    + fecha.format(new Date(resultado.vigencia_desde)));
  escribir('cotizacion', tipoCambio ? 'BCRA · ' + fecha.format(new Date(tipoCambio.fecha)) + ' · '
    + equivalenciaDolar(tipoCambio) : 'Conversión a USD sin cotización disponible.');
  if (tipoCambio) mostrarCotizacion(tipoCambio);
  mostrarFuente(resultado);
  porId('resolucion').href = resultado.resolucion;
  porId('resolucion').hidden = false;
  estadoMapa(tipoTerreno(resultado) + ' · ' + precioTerreno(resultado));
}

function mostrarCatastro(registros, ubicacion, cercanas) {
  parcelas = L.layerGroup().addTo(mapa);
  const opciones = registros.map(registro =>
    L.geoJSON(registro.geometria, { style: estiloParcela, bubblingMouseEvents: false }).addTo(parcelas)
  );
  function seleccionar(indice) {
    const registro = registros[indice];
    opciones.forEach((capa, i) => capa.setStyle(i === indice ? estiloActivo : estiloParcela));
    const catastro = identificarParcela(registro);
    const superficie = registro.superficie_m2 > 0 ? ' · ' + numero.format(registro.superficie_m2) + ' m² de terreno' : '';
    escribir('tipo', 'Parcela catastral');
    escribir('detalle', catastro + superficie);
    if (registro.direccion) escribir('lugar', registro.direccion + ', ' + nombreLugar(ubicacion) + ' · Domicilio catastral');
    for (const [i, boton] of [...porId('parcelas').querySelectorAll('button')].entries()) {
      boton.setAttribute('aria-pressed', String(i === indice));
    }
    mostrarFuente(registro);
  }
  opciones.forEach((capa, i) => capa.on('click', () => seleccionar(i)));
  if (cercanas || registros.length > 1) {
    mostrarOpciones(porId('parcelas'), registros, registro =>
      registro.direccion ? registro.direccion + ' · ' + identificarParcela(registro) : identificarParcela(registro),
    seleccionar, true);
  } else {
    seleccionar(0);
  }
}

function identificarParcela(registro) {
  const partida = String(registro.partida ?? '');
  if (partida) return 'Partida ' + partida.slice(0, 3) + '–' + partida.slice(3);
  return 'Nomenclatura ' + registro.nomenclatura;
}

function mostrarResultados(datos, direccion) {
  const { resultados, ubicacion } = datos;
  mostrarUbicacion(ubicacion, direccion);
  if (provincias.has(ubicacion.provincia?.id)) porId('provincia').value = ubicacion.provincia.id;
  if (!resultados.length) {
    const mensajes = {
      solo_catastro: 'Catastro publicó la parcela. La valuación se consulta en el portal oficial.',
      catastro_cercano: 'Elegí una parcela cercana. La valuación se consulta en el portal oficial.',
      sin_cobertura: 'La consulta automática de valores todavía no cubre ' + ubicacion.provincia?.nombre + '.',
      fuera_de_cobertura: 'El punto está fuera de la cobertura de Georef.',
      sin_valor: 'La fuente no devolvió un valor para ese punto. Probá haciendo clic dentro de un terreno.'
    };
    const mensaje = datos.catastro_no_disponible ? 'El servicio de catastro no respondió. Consultá el portal oficial.'
      : mensajes[datos.estado];
    estado(mensaje);
    estadoMapa(mensaje);
    if (datos.parcelas?.length) mostrarCatastro(datos.parcelas, ubicacion, datos.estado === 'catastro_cercano');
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
    mostrarFicha(resultados[indice], datos.tipo_cambio);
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
  if (!desdeMapa) {
    mapa.setView(posicion, Math.max(mapa.getZoom(), 17), { animate: !movimientoReducido.matches });
  }

  estado('Consultando las fuentes oficiales…');
  estadoMapa('Consultando valor del suelo…');
  try {
    const consultarCercanas = direccion || (desdeMapa && mapa.getZoom() >= 14);
    const datos = await consultarUbicacion(punto, { signal, direccionAproximada: Boolean(consultarCercanas) });
    if (signal.aborted) return;
    mostrarResultados(datos, direccion);
    const ubicacion = datos.ubicacion;
    if (!direccion && ubicacion.provincia && !ubicacion.altura && !datos.parcelas?.some(parcela => parcela.direccion)) {
      const domicilio = await buscarDomicilioAproximado(punto, signal).catch(() => null);
      if (domicilio && !signal.aborted) {
        escribir('lugar', [domicilio, nombreLugar(ubicacion)].filter(Boolean).join(', ') + ' · Domicilio aproximado (Esri)');
      }
    }
  } catch (error) {
    if (signal.aborted) return;
    mostrarUbicacion(punto, direccion);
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
  const provincia = porId('provincia').value;
  if (!direccion) {
    estado('Ingresá calle y altura.');
    return;
  }

  estado('Buscando la dirección en Georef…');
  try {
    const opciones = await buscarDirecciones(direccion, localidad, provincia, signal);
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
porId('provincia').addEventListener('change', () => {
  iniciarConsulta();
  vistaProvincial();
});
for (const referencia of Object.values(referenciasProvinciales).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-AR'))) {
  const fila = document.createElement('li');
  const enlace = document.createElement('a');
  enlace.href = referencia.url;
  enlace.textContent = referencia.texto;
  fila.append(referencia.nombre + ' · ', enlace);
  porId('portales').append(fila);
}

activarTema();
if (porId('dolar')) {
  cargarCotizacion();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') cargarCotizacion();
  });
}
iniciarMapa();
cargarProvincias();
