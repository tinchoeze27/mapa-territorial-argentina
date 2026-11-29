export async function leerJson(url, signal) {
  const limite = AbortSignal.timeout(9000);
  const respuesta = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: signal ? AbortSignal.any([signal, limite]) : limite
  });
  if (!respuesta.ok) throw new Error(new URL(url).hostname + ' devolvió HTTP ' + respuesta.status);
  return respuesta.json();
}

export async function consultarWfs(servicio, capa, punto, signal, radio = 0) {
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

export async function consultarParcelasArcgis(servicio, campos, punto, signal, radio, formato = 'geojson') {
  const url = new URL(servicio);
  url.search = new URLSearchParams({
    geometry: punto.lon + ',' + punto.lat,
    geometryType: 'esriGeometryPoint',
    inSR: 4326, outSR: 4326, spatialRel: 'esriSpatialRelIntersects',
    outFields: campos, returnGeometry: true, f: formato,
    resultRecordCount: 20, ...(radio && { distance: radio, units: 'esriSRUnit_Meter' })
  });
  const datos = await leerJson(url, signal);
  if (!Array.isArray(datos.features)) throw new Error(url.hostname + ' no devolvió una colección.');
  return datos.features;
}
