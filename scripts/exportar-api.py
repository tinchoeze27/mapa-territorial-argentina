"""Genera los recursos JSON servidos por GitHub Pages desde datos/territorio.json."""

import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path


RAIZ = Path(__file__).resolve().parents[1]
API = RAIZ / "api"
LONGITUDES = {"provincias": 2, "departamentos": 5, "localidades": 8}


def indexar(filas, recurso):
    patron = rf"[0-9]{{{LONGITUDES[recurso]}}}"
    indice = {}
    for fila in filas:
        codigo = fila["id"]
        if not isinstance(codigo, str) or not re.fullmatch(patron, codigo) or codigo in indice:
            raise ValueError(f"Código inválido o duplicado en {recurso} ({codigo!r})")
        indice[codigo] = fila
    return indice


def agrupar(filas, campo_padre, padres):
    grupos = defaultdict(list)
    for fila in filas:
        codigo = fila[campo_padre]
        if codigo not in padres:
            raise ValueError(f"El registro {fila['id']} referencia un {campo_padre} inexistente ({codigo})")
        grupos[codigo].append(fila)
    return grupos


def agrupar_nombres(datos):
    grupos = defaultdict(lambda: {recurso: [] for recurso in LONGITUDES})
    for recurso in LONGITUDES:
        for fila in datos[recurso]:
            nombre = unicodedata.normalize("NFD", fila["nombre"])
            sin_tildes = "".join(letra for letra in nombre if not unicodedata.category(letra).startswith("M"))
            clave = re.sub(r"[^a-z0-9]+", "-", sin_tildes.lower()).strip("-")
            if not clave:
                raise ValueError(f"Nombre sin clave válida para el registro {fila['id']}")
            grupos[clave][recurso].append(fila)
    return grupos


def serializar(datos):
    return (json.dumps(datos, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n").encode()


def exportar():
    original = (RAIZ / "datos/territorio.json").read_bytes()
    datos = json.loads(original)
    indices = {recurso: indexar(datos[recurso], recurso) for recurso in LONGITUDES}
    departamentos = agrupar(datos["departamentos"], "provincia_id", indices["provincias"])
    localidades = agrupar(datos["localidades"], "departamento_id", indices["departamentos"])

    archivos = {API / "territorio.json": original}
    anteriores = set()
    for recurso, indice in indices.items():
        archivos[API / f"{recurso}.json"] = serializar(datos[recurso])
        carpeta = API / recurso
        archivos.update({carpeta / f"{codigo}.json": serializar(fila) for codigo, fila in indice.items()})
        digitos = "[0-9]" * LONGITUDES[recurso]
        anteriores.update(carpeta.glob(f"{digitos}.json"))

    for padre, hijo, grupos in [
        ("provincias", "departamentos", departamentos),
        ("departamentos", "localidades", localidades),
    ]:
        carpeta = API / padre
        for codigo in indices[padre]:
            archivos[carpeta / codigo / f"{hijo}.json"] = serializar(grupos.get(codigo, []))
        digitos = "[0-9]" * LONGITUDES[padre]
        anteriores.update(carpeta.glob(f"{digitos}/{hijo}.json"))

    carpeta = API / "nombres"
    archivos.update({
        carpeta / f"{clave}.json": serializar(grupo)
        for clave, grupo in agrupar_nombres(datos).items()
    })
    anteriores.update(carpeta.glob("*.json"))

    for ruta, contenido in archivos.items():
        if not ruta.is_file() or ruta.read_bytes() != contenido:
            ruta.parent.mkdir(parents=True, exist_ok=True)
            ruta.write_bytes(contenido)
    for ruta in anteriores.difference(archivos):
        ruta.unlink()

    print(f"Exportados {len(archivos)} recursos JSON.")


if __name__ == "__main__":
    exportar()
