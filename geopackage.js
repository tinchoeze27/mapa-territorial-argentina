let sqlite;

function leerPoligonos(bytes) {
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (vista.getUint16(0) !== 0x4750 || vista.getUint8(2) !== 0) {
    throw new Error('Geometría GeoPackage inválida');
  }
  const flags = vista.getUint8(3);
  // La envolvente opcional precede a las coordenadas WKB.
  const tamanosEnvolvente = [0, 32, 48, 48, 64];
  const tamano = tamanosEnvolvente[(flags >> 1) & 7];
  if (tamano === undefined) throw new Error('Envolvente GeoPackage inválida');
  let cursor = 8 + tamano;
  if (flags & 16) return [];

  function leerGeometria() {
    const littleEndian = vista.getUint8(cursor++) === 1;
    const entero = () => {
      const numero = vista.getUint32(cursor, littleEndian);
      cursor += 4;
      return numero;
    };
    const coordenada = () => {
      const numero = vista.getFloat64(cursor, littleEndian);
      cursor += 8;
      return numero;
    };
    function leerLista(leer, minimoBytes) {
      const cantidad = entero();
      if (cantidad > (vista.byteLength - cursor) / minimoBytes) {
        throw new Error('Geometría GeoPackage incompleta');
      }
      return Array.from({ length: cantidad }, leer);
    }
    const tipo = entero();
    if (tipo === 3) {
      return [leerLista(() => leerLista(() => [coordenada(), coordenada()], 16), 4)];
    }
    if (tipo === 6) return leerLista(leerGeometria, 9).flat();
    throw new Error('La geometría de Georef no es un polígono');
  }

  return leerGeometria();
}

export async function poligonoGeoPackage(archivo, recurso, id) {
  sqlite ??= globalThis.initSqlJs({
    locateFile: nombre => new URL(`./sqljs/${nombre}`, import.meta.url).href
  });
  const { Database } = await sqlite;
  const base = new Database(new Uint8Array(archivo));
  try {
    const tabla = recurso.replace('-', '_');
    const [resultado] = base.exec(`SELECT geom FROM "${tabla}" WHERE id = ?`, [id]);
    const poligonos = (resultado?.values ?? []).flatMap(([geom]) => geom ? leerPoligonos(geom) : []);
    return poligonos.length ? { type: 'MultiPolygon', coordinates: poligonos } : null;
  } finally {
    base.close();
  }
}
