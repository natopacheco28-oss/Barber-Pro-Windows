"""Rutas portables de Barber Pro Windows.

Toda la información (base de datos, configuración, imágenes, respaldos y
registros) vive en carpetas junto al ejecutable, nunca en el perfil del
usuario. Estructura resultante:

    Barber Pro/
    ├── BarberPro.exe            (o main.py en modo desarrollo)
    ├── assets/                  (recursos empaquetados: logo, icono)
    ├── data/                    (barber_pro.db, config.json, security.json,
    │                             imgs/, logs/)
    └── backups/                 (respaldos automáticos y manuales)
"""
from __future__ import annotations

import sys
import tempfile
from pathlib import Path


def app_base_dir() -> Path:
    """Carpeta base del programa (carpeta del .exe o raíz del repo)."""
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parents[2]


def resources_dir() -> Path:
    """Carpeta de recursos empaquetados (assets/: logo, icono)."""
    if getattr(sys, "frozen", False):
        meipass = getattr(sys, "_MEIPASS", None)
        if meipass:
            return Path(meipass) / "assets"
        return app_base_dir() / "_internal" / "assets"
    return app_base_dir() / "assets"


def logo_asset_path() -> Path:
    return resources_dir() / "logo.png"


def icon_asset_path() -> Path:
    return resources_dir() / "icon.ico"


def qml_dir() -> Path:
    if getattr(sys, "frozen", False):
        meipass = getattr(sys, "_MEIPASS", None)
        if meipass:
            return Path(meipass) / "app" / "qml"
        return app_base_dir() / "_internal" / "app" / "qml"
    return app_base_dir() / "app" / "qml"


# ---------------------------------------------------------------------------
# Carpetas de datos portables
# ---------------------------------------------------------------------------

def data_dir() -> Path:
    return app_base_dir() / "data"


def images_dir() -> Path:
    return data_dir() / "imgs"


def logs_dir() -> Path:
    return data_dir() / "logs"


def backups_default_dir() -> Path:
    return app_base_dir() / "backups"


def database_path() -> Path:
    return data_dir() / "barber_pro.db"


def config_file() -> Path:
    return data_dir() / "config.json"


def security_file() -> Path:
    return data_dir() / "security.json"


def ensure_directories() -> None:
    for d in (data_dir(), images_dir(), logs_dir(), backups_default_dir()):
        d.mkdir(parents=True, exist_ok=True)


def is_base_dir_writable() -> bool:
    """Comprueba que la carpeta base admite escritura (programa portable)."""
    probe = app_base_dir() / ".write_test"
    try:
        with open(probe, "w", encoding="utf-8") as fh:
            fh.write("ok")
        probe.unlink(missing_ok=True)
        return True
    except OSError:
        try:
            with tempfile.NamedTemporaryFile(dir=str(app_base_dir()), prefix=".write_test_"):
                return True
        except OSError:
            return False


def resolve_portable(stored: str | None) -> Path:
    """Resuelve una ruta guardada en configuración (relativa a la base)."""
    if not stored:
        return Path()
    p = Path(stored)
    if p.is_absolute():
        return p
    return app_base_dir() / p


def portable_path(path: Path) -> str:
    """Convierte una ruta absoluta a relativa a la base si es posible."""
    try:
        return str(Path(path).resolve().relative_to(app_base_dir()))
    except ValueError:
        return str(path)
