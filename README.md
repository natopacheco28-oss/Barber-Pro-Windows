# Barber Pro Windows

Port nativo para Windows de Barber Pro Android. Aplicación independiente de administración profesional de barberías, construida con Python 3.11 + PySide6 (Qt 6) + QML. No requiere Android, ni Python, ni dependencias externas en el equipo del usuario final.

---

## 🚀 Instalación rápida

### Opción A: Instalador (recomendado)
1. Descarga `BarberPro-Setup.exe` desde [Releases](https://github.com/natopacheco28-oss/Barber-Pro-Windows/releases)
2. Ejecuta el instalador y sigue los pasos
3. Inicia «Barber Pro» desde el menú Inicio o el acceso directo del escritorio

### Opción B: Portable (ZIP)
1. Descarga `BarberPro-<versión>-Windows.zip` desde Releases
2. Descomprime en una carpeta **con permisos de escritura** (ej. `C:\BarberPro`)
3. Ejecuta `BarberPro.exe`

> ⚠️ **Importante**: La aplicación guarda la base de datos, respaldos y configuración en carpetas `data/` y `backups/` junto al ejecutable. **No la instales en `Program Files`** ni en carpetas protegidas; usa una ruta donde tu usuario tenga permisos de escritura (ej. `C:\BarberPro`, `D:\Apps\BarberPro`, tu escritorio, etc.).

---

## 🔐 Primer arranque

1. Se abre el **asistente inicial**:
   - Nombre de la barbería (obligatorio)
   - Teléfono, dirección (opcional)
   - **Clave maestra** (mínimo 8 caracteres) — protégela, da acceso al menú de mantenimiento (Ctrl+P)
2. La app crea tu negocio y te lleva al **login**
3. Credenciales por defecto: **usuario `nato` / contraseña `1208`**
4. Inmediatamente: `Ctrl+M` → cambia usuario y contraseña por los tuyos

---

## ⌨️ Atajos de teclado

| Tecla | Acción |
|-------|--------|
| `Ctrl+M` | Administración de credenciales (usuario/contraseña de login) |
| `Ctrl+P` | Menú de mantenimiento protegido por clave maestra |

---

## 🏗️ Arquitectura y datos

- **Motor**: PySide6 (Qt 6) + QML — UI nativa, fluida, 60 FPS
- **Base de datos**: SQLite (`data/barber_pro.db`) con migraciones versionadas
- **Seguridad**: PBKDF2-HMAC-SHA256 (200k iteraciones) + sal aleatoria
  - Credenciales de login vinculadas al **HWID** del equipo (MachineGuid de Windows)
  - Si copias la carpeta a otro PC, las credenciales personalizadas se invalidan y vuelven a `nato / 1208`
- **Estructura portable** (todo junto al `.exe`):
  ```
  BarberPro/
  ├── BarberPro.exe
  ├── assets/              (logo, icono)
  ├── data/
  │   ├── barber_pro.db    (SQLite)
  │   ├── config.json      (ajustes)
  │   ├── security.json    (hashes de claves)
  │   ├── imgs/            (logos personalizados)
  │   └── logs/            (app.log rotativo)
  └── backups/             (respaldos .db con timestamp)
  ```

---

## ✨ Módulos implementados

| Módulo | Funciones clave |
|--------|-----------------|
| **Resumen** | KPIs del día, citas pendientes, ingresos, top barberos |
| **Agenda** | Vista día/semana/mes, crear/editar/cancelar citas, conflicto de horarios por barbero, estados (Pendiente → Confirmada → En curso → Completada / Cancelada / No asistió) |
| **Clientes** | Alta/baja/edición, historial de visitas, gasto total, puntos de fidelidad, WhatsApp directo |
| **Servicios** | CRUD catálogo, precio, duración, activar/pausar, 8 servicios semilla |
| **Barberos** | Alta/baja/edición, especialidad, comisión (% o $ fijo), color ID, productividad (cortes, ingresos, comisión por día/semana/mes) |
| **Caja** | Apertura con fondo inicial, cobro (efectivo/tarjeta/transferencia), descuentos, canje puntos, cierre con conteo y diferencia, movimientos entrada/salida, historial de ventas, ticket térmico |
| **Fidelidad** | Configurable (pesos por punto, puntos por visita, valor del punto, mínimo para canjear), catálogo de recompensas (descuento $ / servicio gratis), canje en caja |
| **Reportes** | Períodos (hoy, 7d, 30d, mes, mes anterior), ingresos/día, top 6 servicios, ranking barberos con comisión estimada, citas por estado |
| **Notificaciones** | Recordatorios automáticos (configurable minutos antes), centro de notificaciones (marcar leídas, borrar leídas) |
| **WhatsApp** | Plantillas editables con variables `{cliente} {negocio} {fecha} {hora} {servicio} {barbero} {precio}`, abre `wa.me` listo para enviar (sin API de pago) |
| **Impresión térmica** | ESC/POS 58/80 mm, detección automática de papel, logo centrado en B/N, vista previa, ticket de prueba, corte automático, apertura de cajón |
| **Ajustes** | Datos del negocio, logo, ticket, notificaciones, WhatsApp, impresora, respaldo |
| **Mantenimiento (Ctrl+P)** | Respaldar ahora / Ver respaldos / Restaurar / **Restablecer parcial** (escribe `BORRAR`) / **Restablecer TODO** (escribe `REINICIAR`) — siempre con respaldo previo automático |

---

## 🖨️ Impresoras térmicas soportadas

- **58 mm** (32 columnas) y **80 mm** (48 columnas)
- USB, Bluetooth (si Windows la ve como impresora), Serie (vía driver virtual COM)
- ESC/POS nativo: logo rasterizado (GS v 0), CP437 (acentos/ñ), corte parcial (GS V), cajón (ESC p)
- Detección automática de formato por nombre/driver/PaperWidth de Windows
- Realineación «anti-escalera» si el ticket viene formateado para otro ancho

---

## 🛡️ Seguridad

- **Login**: usuario/contraseña con hash PBKDF2 + sal. 5 fallos → bloqueo progresivo (1s, 2s, 4s… máx 60s).
- **Clave maestra**: configurada en el primer arranque (mín. 8 car.). Protege menú mantenimiento.
- **HWID**: credenciales personalizadas vinculadas al `MachineGuid` de Windows (estable ante actualizaciones normales). En otro PC → vuelven a `nato / 1208`.
- **Respaldos**: automáticos al cerrar (configurable) y manuales. Restauración segura (copia previa automática).
- **Transacciones**: SQLite WAL + `BEGIN IMMEDIATE` — integridad ante cortes de luz.

---

## 🧪 Desarrollo

```powershell
# Clonar
git clone https://github.com/natopacheco28-oss/Barber-Pro-Windows.git
cd Barber-Pro-Windows

# Entorno
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Ejecutar
python main.py
```

### Pruebas
```powershell
pytest --tb=short -ra
python scripts/smoke_test.py
```

### Build local (requiere Inno Setup 6 para instalador)
```powershell
pip install pyinstaller
python -m PyInstaller barber_pro.spec --noconfirm --clean
# Portable ZIP
Compress-Archive -Path dist\BarberPro\* -DestinationPath BarberPro-Windows.zip -Force
# Instalador (opcional)
"${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe" /DMyAppVersion=1.0.0 installer\BarberPro.iss
```

---

## 📦 CI/CD (GitHub Actions)

El workflow `.github/workflows/build.yml`:
1. Corre pruebas en Ubuntu (pytest + smoke QML offscreen)
2. En Windows: compila con PyInstaller, verifica arranque del EXE, crea instalador Inno Setup
3. Sube artefactos: `BarberPro-Windows-Portable.zip` y `BarberPro-Setup.exe`
4. En tags `v*`: publica Release de GitHub con ambos archivos

---

## 📄 Licencia y créditos

**Uso comercial** — ver `LICENSE.txt`.

Desarrollado por **Nathanael Pacheco**  
📞 WhatsApp: **+51 986 110 7921**  
🌐 GitHub: [natopacheco28-oss](https://github.com/natopacheco28-oss)

> *Barber Pro — powered by Nathanael Pacheco — Contáctanos al 986 110 7921 para desarrollo de sistemas a tu medida.*