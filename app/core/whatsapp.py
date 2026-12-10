"""Integración con WhatsApp (sin API de pago).

Prepara el mensaje y abre ``https://wa.me/<numero>?text=...`` en el
navegador; el usuario presiona ENVIAR manualmente. No se envía nada sin
intervención humana.
"""
from __future__ import annotations

import re
import urllib.parse


def normalize_phone(phone: str, default_country: str = "52") -> str:
    digits = re.sub(r"\D", "", phone or "")
    if not digits:
        return ""
    if digits.startswith("00"):
        digits = digits[2:]
    country = re.sub(r"\D", "", default_country or "52") or "52"
    if len(digits) == 10:                     # número nacional → agregar país
        digits = country + digits
    elif len(digits) == 11 and digits.startswith("1") and country == "52":
        digits = "52" + digits[1:]            # formato antiguo 1xxxxxxxxxx
    elif len(digits) in (12, 13) and digits.startswith(country * 2):
        digits = digits[len(country):]        # evitar duplicar el país
    return digits


def render_template(template: str, values: dict[str, str]) -> str:
    """Sustituye {variables}; elimina líneas que queden vacías."""
    message = template or ""
    for key, value in values.items():
        message = message.replace("{" + key + "}", str(value or ""))
    # Quitar líneas que quedaron solo con una etiqueta vacía
    lines = [ln.rstrip() for ln in message.splitlines()]
    return "\n".join(ln for ln in lines if ln.strip())


def build_whatsapp_url(phone: str, message: str, country_code: str = "52") -> str:
    number = normalize_phone(phone, country_code)
    if not number:
        raise ValueError("El cliente no tiene un teléfono válido.")
    return f"https://wa.me/{number}?text={urllib.parse.quote(message)}"
