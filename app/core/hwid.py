"""Huella de hardware (HWID) para vincular credenciales al equipo.

Usa el ``MachineGuid`` de Windows (HKLM\\SOFTWARE\\Microsoft\\Cryptography),
un identificador estable que NO cambia con actualizaciones normales del
sistema ni con cambios de hardware menores. Como respaldo (o en otros
sistemas operativos) se combinan nombre de máquina y MAC.

La huella es una vinculación LOCAL de conveniencia, no una protección
absoluta contra manipulación: quien tenga acceso físico total y permisos
de administrador puede alterar cualquier identificador de hardware.
"""
from __future__ import annotations

import hashlib
import platform
import sys
import uuid

_APP_SALT = "BarberPro|HWID|v1"


def _machine_guid() -> str:
    """Lee el MachineGuid de Windows; '' si no está disponible."""
    if sys.platform != "win32":
        return ""
    try:
        import winreg  # type: ignore[import-not-found]

        with winreg.OpenKey(
            winreg.HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Cryptography",
        ) as key:
            value, _ = winreg.QueryValueEx(key, "MachineGuid")
            return str(value).strip().lower()
    except Exception:
        return ""


def machine_fingerprint() -> str:
    """Devuelve la huella estable del equipo (hex SHA-256)."""
    source = _machine_guid()
    if not source:
        # Respaldo: host + MAC (menos estable, pero razonable y multiplataforma)
        source = f"{platform.node()}|{uuid.getnode()}"
    digest = hashlib.sha256(f"{_APP_SALT}|{source}".encode("utf-8")).hexdigest()
    return digest
