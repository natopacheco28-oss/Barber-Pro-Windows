"""Configuración de Barber Pro Windows (JSON portable).

Guarda los datos de la barbería, preferencias del ticket, fidelidad,
notificaciones e impresora en ``data/config.json``, junto al ejecutable.
Los valores nuevos se fusionan con los predeterminados al cargar, de modo
que una actualización nunca rompe la configuración existente.
"""
from __future__ import annotations

import copy
import json
import threading
from pathlib import Path
from typing import Any

DEFAULT_SETTINGS: dict[str, Any] = {
    "business": {
        "configured": False,       # True tras completar el asistente inicial
        "name": "Barber Pro",
        "address": "",
        "phone": "",
        "whatsapp": "",
        "email": "",
        "logo_path": "",            # ruta portable del logo personalizado
        "currency": "MXN",
        "currency_symbol": "$",
        "open_time": "09:00",
        "close_time": "20:00",
        "working_days": "1,2,3,4,5,6",
        "default_duration": 30,     # minutos por defecto para una cita
    },
    "ticket": {
        "currency": "$",
        "footer": "¡Gracias por su visita! Vuelva pronto.",
        "header_note": "",
        "width_chars": 48,          # 32 → 58 mm · 48 → 80 mm
        "printer_name": "",         # impresora instalada en Windows
        "show_logo": True,
        "auto_cut": True,
        "auto_print": True,
        "open_drawer": False,
    },
    "loyalty": {
        "enabled": True,
        "pesos_per_point": 100,     # pesos de compra por 1 punto
        "points_per_visit": 1,      # puntos extra por visita/servicio
        "point_value": 1.0,         # valor en pesos de 1 punto
        "min_redeem": 50,           # mínimo de puntos para canjear
    },
    "notifications": {
        "reminders_enabled": True,
        "reminder_minutes": 60,     # avisar N minutos antes de la cita
    },
    "whatsapp": {
        "country_code": "52",       # clave de país para wa.me
        "confirm_template": (
            "Hola {cliente}, te confirmamos tu cita en {negocio} para el "
            "{fecha} a las {hora} ({servicio} con {barbero}). ¡Te esperamos!"
        ),
        "reminder_template": (
            "Hola {cliente}, te recordamos tu cita en {negocio} hoy {fecha} "
            "a las {hora} ({servicio}). ¡Te esperamos!"
        ),
    },
    "paths": {
        "backup_dir": "",           # vacío → carpeta backups/ junto al exe
    },
    "backup": {
        "auto_on_close": True,
        "keep": 10,
    },
}


def _deep_merge(base: dict, extra: dict) -> dict:
    result = copy.deepcopy(base)
    for key, value in (extra or {}).items():
        if key in result and isinstance(result[key], dict) and isinstance(value, dict):
            result[key] = _deep_merge(result[key], value)
        else:
            result[key] = value
    return result


class Settings:
    """Acceso a la configuración con claves punteadas: ``ticket.footer``."""

    def __init__(self, path: Path):
        self.path = Path(path)
        self._lock = threading.RLock()
        self._data = copy.deepcopy(DEFAULT_SETTINGS)
        self.load()

    # Carga / guardado ----------------------------------------------------

    def load(self) -> None:
        with self._lock:
            if self.path.exists():
                try:
                    with open(self.path, encoding="utf-8") as fh:
                        stored = json.load(fh)
                    self._data = _deep_merge(DEFAULT_SETTINGS, stored)
                except (OSError, json.JSONDecodeError):
                    # Archivo dañado: se conservan los valores por defecto
                    self._data = copy.deepcopy(DEFAULT_SETTINGS)
            else:
                self._data = copy.deepcopy(DEFAULT_SETTINGS)

    def save(self) -> None:
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            with open(tmp, "w", encoding="utf-8") as fh:
                json.dump(self._data, fh, indent=2, ensure_ascii=False)
            tmp.replace(self.path)

    # Acceso ---------------------------------------------------------------

    def get(self, key: str, default: Any = None) -> Any:
        with self._lock:
            node: Any = self._data
            for part in key.split("."):
                if not isinstance(node, dict) or part not in node:
                    return default
                node = node[part]
            return node

    def set(self, key: str, value: Any, save: bool = True) -> None:
        with self._lock:
            node = self._data
            parts = key.split(".")
            for part in parts[:-1]:
                node = node.setdefault(part, {})
            node[parts[-1]] = value
        if save:
            self.save()

    def update(self, values: dict[str, Any]) -> None:
        for key, value in values.items():
            self.set(key, value, save=False)
        self.save()

    def as_dict(self) -> dict:
        with self._lock:
            return copy.deepcopy(self._data)

    def reset_to_defaults(self) -> None:
        """Restaura TODO a valores de fábrica (restablecer TODO)."""
        with self._lock:
            self._data = copy.deepcopy(DEFAULT_SETTINGS)
            self.save()
