"""Constructor del texto del ticket térmico de Barber Pro (58/80 mm).

Genera texto alineado por caracteres (32 columnas en 58 mm, 48 en 80 mm).
El mismo texto se usa para la vista previa en pantalla y para la impresión
ESC/POS, de modo que lo que ves es lo que sale.
"""
from __future__ import annotations

from typing import Any
from datetime import datetime

# Anchos de papel soportados
PAPER_WIDTHS = {58: 32, 80: 48}

SEP_MAIN = "="
SEP_THIN = "-"

PAYMENT_LABELS = {"cash": "Efectivo", "card": "Tarjeta", "transfer": "Transferencia"}


def money(value: float, currency: str = "$") -> str:
    return f"{currency}{(value or 0):,.2f}"


def _center(text: str, width: int) -> str:
    text = text.strip()
    if len(text) >= width:
        return text[:width]
    return " " * ((width - len(text)) // 2) + text


def _split_lr(left: str, right: str, width: int) -> str:
    left, right = left.strip(), right.strip()
    space = width - len(right)
    if space <= 0 or len(left) > space - 1:
        return f"{left} {right}".rstrip()
    return left + " " * (space - len(left)) + right


def _wrap(text: str, width: int) -> list[str]:
    text = (text or "").strip()
    if not text:
        return []
    words, lines, current = text.split(), [], ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if len(candidate) <= width:
            current = candidate
        else:
            if current:
                lines.append(current)
            while len(word) > width:
                lines.append(word[:width])
                word = word[width:]
            current = word
    if current:
        lines.append(current)
    return lines


def build_sale_ticket_text(sale: dict, settings: Any,
                           width: int | None = None) -> str:
    """Texto completo del ticket de una venta.

    ``sale`` debe incluir: folio, created_at, barber_name?, client_name?,
    items (lista de dicts con service_name, quantity, unit_price, line_total),
    subtotal, discount, total, payment_method, paid, change_due,
    points_earned?, points_balance?.
    """
    if width is None:
        width = int(settings.get("ticket.width_chars", 48))
    currency = settings.get("ticket.currency", "$")
    business = settings.get("business.name", "Barber Pro")
    address = settings.get("business.address", "")
    phone = settings.get("business.phone", "")
    footer = settings.get("ticket.footer", "")
    header_note = settings.get("ticket.header_note", "")

    lines: list[str] = []

    # Encabezado del negocio
    for ln in _wrap(str(business).upper(), width):
        lines.append(_center(ln, width))
    if address:
        for ln in _wrap(str(address), width):
            lines.append(_center(ln, width))
    if phone:
        lines.append(_center(f"Tel: {phone}", width))
    if header_note:
        for ln in _wrap(str(header_note), width):
            lines.append(_center(ln, width))

    lines.append(SEP_MAIN * width)

    # Datos de la venta
    folio = sale.get("folio", 0)
    lines.append(_split_lr(f"Ticket #{int(folio):06d}", "", width))
    lines.append(f"Fecha: {sale.get('created_at', '')}")
    if sale.get("barber_name"):
        lines.append(f"Barbero: {sale['barber_name']}")
    if sale.get("client_name"):
        lines.append(f"Cliente: {sale['client_name']}")

    lines.append(SEP_THIN * width)

    # Partidas
    for item in sale.get("items", []):
        qty = float(item.get("quantity", 1))
        qty_txt = f"{qty:.2f}".rstrip("0").rstrip(".")
        name = str(item.get("service_name", ""))
        amount = money(float(item.get("line_total", 0)), currency)
        lines.append(_split_lr(f"{qty_txt} x {name}", amount, width))

    lines.append(SEP_THIN * width)

    subtotal = float(sale.get("subtotal", 0))
    discount = float(sale.get("discount", 0))
    total = float(sale.get("total", 0))
    lines.append(_split_lr("Subtotal", money(subtotal, currency), width))
    if discount > 0:
        lines.append(_split_lr("Descuento", f"-{money(discount, currency)}", width))
    lines.append(_split_lr("TOTAL", money(total, currency), width))

    method = PAYMENT_LABELS.get(str(sale.get("payment_method", "cash")), "Efectivo")
    lines.append(_split_lr(
        f"Pago ({method})", money(float(sale.get("paid", total)), currency), width))
    if str(sale.get("payment_method")) == "cash":
        lines.append(_split_lr("Cambio",
                               money(float(sale.get("change_due", 0)), currency), width))

    points = int(sale.get("points_earned") or 0)
    balance = sale.get("points_balance")
    if points or balance:
        lines.append(SEP_THIN * width)
        if points:
            lines.append(_split_lr("Puntos ganados", f"+{points}", width))
        if balance is not None:
            lines.append(_split_lr("Balance de puntos", f"{int(balance)} pts", width))

    lines.append(SEP_MAIN * width)

    if footer:
        for ln in _wrap(str(footer), width):
            lines.append(_center(ln, width))
    if sale.get("barber_name"):
        for ln in _wrap(f"Atendido por {sale['barber_name']}", width):
            lines.append(_center(ln, width))

    return realign_ticket_text("\n".join(lines), width)


def build_test_ticket_text(settings: Any, width: int | None = None) -> str:
    """Ticket de prueba con datos de demostración."""
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    sale = {
        "folio": 1,
        "created_at": now,
        "barber_name": "Barbero de prueba",
        "client_name": "Cliente de prueba",
        "items": [
            {"service_name": "Corte clásico", "quantity": 1, "unit_price": 150.0,
             "line_total": 150.0},
            {"service_name": "Barba", "quantity": 1, "unit_price": 100.0,
             "line_total": 100.0},
        ],
        "subtotal": 250.0,
        "discount": 0.0,
        "total": 250.0,
        "payment_method": "cash",
        "paid": 300.0,
        "change_due": 50.0,
        "points_earned": 2,
        "points_balance": 25,
    }
    return build_sale_ticket_text(sale, settings, width)


def realign_ticket_text(text: str, width: int) -> str:
    """Reajusta el texto del ticket a otro ancho de papel (anti «escalera»)."""
    import re
    import textwrap

    sep_re = re.compile(r"^[=\-]{3,}$")
    lr_re = re.compile(r"^(.*?\S)(\s{2,})(\S.*)$")
    lr_money = re.compile(r"^(.*?\S)\s+([$€£]?[\d][\d.,]*%?)$")
    amount_re = re.compile(r"^[$€£]?[\d][\d.,]*%?$")

    out: list[str] = []
    for raw in text.splitlines():
        raw = raw.rstrip()
        stripped = raw.strip()
        if not stripped:
            out.append("")
            continue
        leading = len(raw) - len(raw.lstrip())
        if sep_re.match(stripped):
            out.append(stripped[0] * width)
            continue
        if len(stripped) <= width:
            if len(raw) <= width:
                out.append(raw)
            elif leading >= 4:
                out.append(stripped.center(width).rstrip())
            else:
                wrapped = textwrap.wrap(stripped, width - leading) or [""]
                out.append(" " * leading + wrapped[0])
                out.extend("  " + part for part in wrapped[1:])
            continue
        m = lr_re.match(stripped)
        target = None
        if m:
            left, right = m.group(1).rstrip(), m.group(3)
            gap = width - len(left) - len(right)
            if gap >= 1:
                out.append(f"{left}{' ' * gap}{right}")
                continue
            if amount_re.match(right) and len(right) <= width:
                left_txt, right_txt = left, right
                target = (left_txt, right_txt)
        else:
            mm = lr_money.match(stripped)
            if mm and amount_re.match(mm.group(2)) and len(mm.group(2)) <= width:
                target = (mm.group(1).rstrip(), mm.group(2))
        if target:
            left, right = target
            if len(left) <= width:
                out.append(left)
            else:
                out.extend("  " + p for p in textwrap.wrap(left, width - 2))
            out.append(right.rjust(width))
            continue
        wrapped = textwrap.wrap(stripped, width - 2) or [""]
        out.append(wrapped[0])
        out.extend(f"  {p}" for p in wrapped[1:])
    return "\n".join(out)
