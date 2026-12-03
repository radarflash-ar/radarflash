"""
RadarFlash · ciclo de búsqueda (lo corre GitHub Actions cada hora).

Funciona igual en la PC con Windows, en la Mac o en los servidores de GitHub:
  1. instala/actualiza lo necesario (Playwright + Chromium) la primera vez,
  2. corre el buscador de ofertas,
  3. guarda los .json nuevos en el repositorio (commit + push).
"""
import glob
import os
import subprocess
import sys
from datetime import datetime, timezone

PY = sys.executable
EN_GITHUB = os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"


def correr(cmd, obligatorio=True):
    print("$", " ".join(cmd), flush=True)
    r = subprocess.run(cmd)
    if obligatorio and r.returncode != 0:
        sys.exit(r.returncode)
    return r.returncode


# 0) Dejar el repositorio limpio y con los datos más nuevos.
#    Si una búsqueda anterior se cortó a mitad de la subida (PC en reposo, conflicto), quedan restos
#    ("rebase-merge") que traban todas las búsquedas siguientes: se limpian acá.
correr(["git", "rebase", "--abort"], obligatorio=False)
correr(["git", "merge", "--abort"], obligatorio=False)
if correr(["git", "fetch", "--quiet", "origin", "main"], obligatorio=False) == 0:
    # empezar SIEMPRE desde lo último que hay en GitHub (código y datos de la búsqueda anterior)
    correr(["git", "checkout", "--quiet", "-B", "main", "origin/main"], obligatorio=False)
    correr(["git", "reset", "--quiet", "--hard", "origin/main"], obligatorio=False)

# 1) Dependencias (en la compu de casa quedan instaladas; las siguientes veces es rápido)
correr([PY, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "-r", "requirements.txt"])
navegador = [PY, "-m", "playwright", "install", "chromium"]
if EN_GITHUB and sys.platform.startswith("linux"):
    navegador.insert(-1, "--with-deps")
correr(navegador)

# 2) Buscar ofertas (si falla, igual se guarda lo que haya)
os.environ.setdefault("PYTHONIOENCODING", "utf-8")
codigo = correr([PY, "scraper_ofertas.py"], obligatorio=False)
print(f"Buscador terminó con código {codigo}", flush=True)

# 3) Guardar los datos en el repositorio
correr(["git", "config", "user.name", "radarflash-bot"])
correr(["git", "config", "user.email", "radarflash-bot@users.noreply.github.com"])
archivos = sorted(glob.glob("*.json"))
if archivos:
    correr(["git", "add", "--"] + archivos)
if subprocess.run(["git", "diff", "--cached", "--quiet"]).returncode != 0:
    equipo = "GitHub" if EN_GITHUB else os.environ.get("RUNNER_NAME", "compu")
    ahora = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
    correr(["git", "commit", "-m", f"Ofertas actualizadas {ahora} UTC ({equipo})"])
    # Subir. Si mientras tanto otra búsqueda subió datos, los archivos de datos de ESTA búsqueda
    # (los más nuevos) ganan el conflicto ("-X theirs" en un rebase = el commit que se está aplicando).
    subido = False
    for intento in range(3):
        if correr(["git", "pull", "--rebase", "-X", "theirs", "--autostash", "origin", "main"], obligatorio=False) != 0:
            correr(["git", "rebase", "--abort"], obligatorio=False)
            continue
        if correr(["git", "push", "origin", "HEAD:main"], obligatorio=False) == 0:
            subido = True
            break
    if not subido:
        correr(["git", "rebase", "--abort"], obligatorio=False)
        print("No se pudieron subir los datos después de 3 intentos.", flush=True)
        sys.exit(1)
else:
    print("Sin cambios en los datos.")
