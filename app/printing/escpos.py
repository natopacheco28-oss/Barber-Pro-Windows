"""Comandos ESC/POS para impresoras térmicas (58 mm y 80 mm).

Genera el flujo de bytes RAW que se envía a la impresora con win32print en
Windows: inicialización, logo rasterizado en blanco y negro, texto, apertura
de cajón monetario y corte de papel.

Referencia rápida de comandos:
    ESC @   → inicializa la impresora
    ESC E n → negrita
    GS v 0  → imprime imagen rasterizada en blanco y negro
    ESC p   → pulso del cajón monetario
    GS V    → corte de papel (66 = parcial, 0 = completo)
"""
from __future__ import annotations

from typing import Optional

# Ancho imprimible en puntos por tamaño de papel:
# 32 caracteres → 58 mm · 44 → 80 mm (detectado) · 48 → 80 mm configurado
PRINTER_DOTS = {32: 384, 44: 512, 48: 576}
# Tamaño del logo impreso (cuadrado, px) por formato — ABCell Pro
LOGO_PX = {32: 128, 44: 148, 48: 148}

ESC = b"\x1b"
GS = b"\x1d"

# Tabla CP437: soporta vocales acentuadas y ñ de manera nativa en estas impresoras
TEXT_ENCODING = "cp437"


class EscposBuilder:
    """Acumula comandos ESC/POS en un buffer de bytes."""

    def __init__(self) -> None:
        self._buffer = bytearray()

    # --- Control ------------------------------------------------------

    def reset(self) -> "EscposBuilder":
        """ESC @ — inicializa la impresora (márgenes y estilo por defecto)."""
        self._buffer += ESC + b"@"
        return self

    def align_center(self) -> "EscposBuilder":
        self._buffer += ESC + b"a\x01"
        return self

    def align_left(self) -> "EscposBuilder":
        self._buffer += ESC + b"a\x00"
        return self

    def bold(self, on: bool = True) -> "EscposBuilder":
        self._buffer += ESC + (b"E\x01" if on else b"E\x00")
        return self

    def feed(self, lines: int = 1) -> "EscposBuilder":
        self._buffer += b"\n" * max(lines, 0)
        return self

    def text(self, line: str = "") -> "EscposBuilder":
        """Añade una línea de texto (codificada CP437 para acentos)."""
        self._buffer += line.encode(TEXT_ENCODING, errors="replace") + b"\n"
        return self

    def raw(self, data: bytes) -> "EscposBuilder":
        self._buffer += data
        return self

    # --- Periféricos --------------------------------------------------

    def drawer(self) -> "EscposBuilder":
        """ESC p — abre el cajón monetario (pin 2, pulso de 100 ms)."""
        self._buffer += ESC + b"p\x00\x19\xfa"
        return self

    def cut(self, partial: bool = True) -> "EscposBuilder":
        """GS V — corte de papel (parcial por defecto, más seguro)."""
        if partial:
            self._buffer += GS + b"V\x42\x00"   # corte parcial con avance
        else:
            self._buffer += GS + b"V\x00"       # corte completo
        return self

    def to_bytes(self) -> bytes:
        return bytes(self._buffer)


# ----------------------------------------------------------------------
# Logo rasterizado en blanco y negro
# ----------------------------------------------------------------------

def raster_logo(image_path, logo_px: int) -> bytes:
    """Convierte el logo a un bitmap 1-bit pequeño (cuadrado `logo_px`)
    listo para `GS v 0`, con ancho múltiplo de 8.

    - `ImageOps.contain` a (logo_px, logo_px) manteniendo proporción —
      el tamaño impreso queda contenido en logo_px × logo_px puntos.
    - Umbral estilo ABCell Pro: el píxel oscuro se imprime (bit = 1).
    """
    from PIL import Image, ImageOps

    logo = Image.open(image_path)
    logo = ImageOps.exif_transpose(logo)
    # PNG/WebP con transparencia: sin esto el fondo transparente se vuelve
    # NEGRO y la impresora saca un manchón sólido (se satura el cabezal).
    if logo.mode in ("RGBA", "LA", "P", "PA"):
        logo = logo.convert("RGBA")
        white = Image.new("RGBA", logo.size, (255, 255, 255, 255))
        logo = Image.alpha_composite(white, logo)
    logo = logo.convert("RGB")

    img = ImageOps.contain(logo, (logo_px, logo_px), Image.Resampling.LANCZOS)
    # Ancho múltiplo de 8 para empaquetar bytes limpio (relleno blanco)
    width = ((img.width + 7) // 8) * 8
    canvas = Image.new("RGB", (width, img.height), (255, 255, 255))
    canvas.paste(img, ((width - img.width) // 2, 0))
    # El fondo oscuro del logo (cuadro azul) NO debe imprimirse: se borra
    # la zona conectada al borde con color parecido al del borde. Sin esto
    # el cuadrado entero sale negro y satura la impresora.
    _erase_edge_background(canvas)
    gray = canvas.convert("L")
    # El dibujo (tijera/poste plateados) es claro: con umbral 128 casi no
    # saldría. Se imprime todo lo que no es fondo borrado ni blanco casi
    # puro, como silueta. Las franjas blancas del poste quedan blancas.
    bw = gray.point(lambda p: 255 if p < 200 else 0).convert("1")

    height = bw.height
    row_bytes = width // 8
    raw = bw.tobytes("raw", "1")
    if len(raw) != row_bytes * height:          # seguridad ante padding raro
        raw = (raw + b"\x00" * (row_bytes * height))[:row_bytes * height]

    # GS v 0: xL/xH = bytes por fila (puntos/8), yL/yH = filas en puntos.
    # Antes se enviaban los puntos (128) en vez de bytes (16): la impresora
    # leía 8 veces más datos por fila y salía manchón/saturación.
    x_l = row_bytes & 0xFF
    x_h = (row_bytes >> 8) & 0xFF
    y_l = height & 0xFF
    y_h = (height >> 8) & 0xFF

    header = GS + b"v0\x00" + bytes([x_l, x_h, y_l, y_h])
    return header + raw


def _erase_edge_background(img) -> None:
    """Borra (pone blanco) todo fondo conectado a la zona ya borrada.

    El logo tiene doble fondo: margen transparente (blanco al componer)
    y dentro un cuadro oscuro azul que NO toca el borde. Por eso el
    borrado se repite: tras borrar un fondo, el color del píxel vecino
    siguiente pasa a ser el nuevo fondo y se borra su región. Solo se
    borra lo conectado a lo ya borrado, así el dibujo interior (poste,
    tijeras) queda intacto.
    """
    import statistics
    from collections import deque

    width, height = img.size
    if width < 3 or height < 3:
        return
    px = img.load()
    border = []
    for x in range(width):
        border.append(px[x, 0])
        border.append(px[x, height - 1])
    for y in range(height):
        border.append(px[0, y])
        border.append(px[width - 1, y])
    erased = bytearray(width * height)

    def flood(bg, seeds) -> int:
        queue = deque()
        for x, y in seeds:
            i = y * width + x
            if not erased[i]:
                erased[i] = 1
                queue.append((x, y))
        count = 0
        while queue:
            x, y = queue.popleft()
            count += 1
            px[x, y] = (255, 255, 255)
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < width and 0 <= ny < height:
                    i = ny * width + nx
                    if erased[i]:
                        continue
                    p = px[nx, ny]
                    if ((p[0] - bg[0]) ** 2 + (p[1] - bg[1]) ** 2
                            + (p[2] - bg[2]) ** 2) < 70 * 70:
                        erased[i] = 1
                        queue.append((nx, ny))
        return count

    # Pasada 1: fondo del borde de la imagen.
    bg = tuple(int(statistics.median(c)) for c in zip(*border))
    seeds = [(x, 0) for x in range(width)] + [(x, height - 1) for x in range(width)]
    seeds += [(0, y) for y in range(height)] + [(width - 1, y) for y in range(height)]
    seeds = [(x, y) for x, y in seeds
             if ((px[x, y][0] - bg[0]) ** 2 + (px[x, y][1] - bg[1]) ** 2
                 + (px[x, y][2] - bg[2]) ** 2) < 70 * 70]
    flood(bg, seeds)

    # Pasadas siguientes: el cuadro interior toca la zona borrada.
    for _ in range(6):
        frontier = []
        for y in range(height):
            for x in range(width):
                if erased[y * width + x]:
                    continue
                p = px[x, y]
                # Nunca borrar el dibujo plateado del centro (tono claro).
                if 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2] > 90:
                    continue
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < width and 0 <= ny < height and erased[ny * width + nx]:
                        frontier.append((x, y))
                        break
        if not frontier:
            break
        bg2 = tuple(int(statistics.median(c))
                    for c in zip(*(px[x, y] for x, y in frontier)))
        seeds2 = [(x, y) for x, y in frontier
                  if ((px[x, y][0] - bg2[0]) ** 2 + (px[x, y][1] - bg2[1]) ** 2
                      + (px[x, y][2] - bg2[2]) ** 2) < 70 * 70]
        if flood(bg2, seeds2) == 0:
            break


# ----------------------------------------------------------------------
# Ticket completo en bytes ESC/POS
# ----------------------------------------------------------------------

def build_escpos(
    ticket_text: str,
    logo_path: Optional[str] = None,
    width_chars: int = 48,
    show_logo: bool = True,
    auto_cut: bool = True,
    open_drawer: bool = False,
) -> bytes:
    """Construye el flujo ESC/POS final del ticket.

    El texto ya viene alineado por caracteres desde `ticket_builder`, así que
    se imprime tal cual; el logo y los periféricos se añaden por comando.
    """
    builder = EscposBuilder()
    builder.reset()

    # Logo PEQUEÑO y centrado, tamaño contenido por formato (ABCell Pro):
    # 58 mm → 128 px · 80 mm → 148 px (antes se estiraba a todo el ancho)
    if show_logo and logo_path:
        try:
            logo_px = LOGO_PX.get(width_chars, 148)
            builder.align_center()
            builder.raw(raster_logo(logo_path, logo_px))
            builder.align_left()
        except Exception:
            # Un logo problemático nunca debe impedir imprimir el ticket
            builder.align_left()
    for line in ticket_text.splitlines():
        builder.text(line)

    builder.feed(3)
    if open_drawer:
        builder.drawer()
    if auto_cut:
        builder.cut(partial=True)

    return builder.to_bytes()
