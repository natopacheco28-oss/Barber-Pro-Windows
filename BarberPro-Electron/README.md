# Barber Pro — TypeScript + Electron + React 19 + Tailwind CSS 4

Conversión completa de **Barber Pro Windows** (antes Python + PySide6/QML) a
TypeScript/Electron/React 19 + Tailwind CSS 4. Mantiene el 100 % de las
funciones, la misma base de datos SQLite (`data/barber_pro.db`) y la misma
estructura portable (carpetas `data/` y `backups/` junto al ejecutable), de modo
que los datos existentes se leen tal cual, sin migración.

## Ejecutar la aplicación

**Para probar:** el portable ya viene descomprimido en

```
dist\Barber Pro V1.3.0\Barber Pro.exe
```

(doble clic; no abre ninguna ventana de consola). También puedes usar el
instalador `dist\Barber Pro V1.3.0-Setup.exe`, o descomprimir el ZIP
`dist\Barber Pro V1.3.0-Windows.zip` en cualquier carpeta con permisos de
escritura.

> Los archivos `.bat` (`desarrollo.bat`, `herramientas-desarrollo.bat`,
> `verificar.bat`) son **solo para desarrollo/compilación**; no hacen falta para
> usar la aplicación.

## Compilar portable e instalador

```bat
herramientas-desarrollo.bat
```

(o `npx electron-builder --win --config electron-builder.yml` + `npm run build`)

Genera en `dist\`:

- `Barber Pro V1.3.0-Setup.exe` — instalador (NSIS)
- `Barber Pro V1.3.0-Windows.zip` — portable (ZIP)
- `Barber Pro V1.3.0\` — portable ya descomprimido para probar

## Estructura portable

```
BarberPro/
├── BarberPro.exe
├── resources/      (logo.png, icon.ico)
├── data/           barber_pro.db, config.json, security.json, imgs/, logs/
└── backups/        respaldos automáticos, manuales y copias completas (.zip)
```

La base de datos, la configuración y los respaldos se guardan junto al
ejecutable: no instales en `Program Files`.

## Arranque y accesos

- Primer arranque: asistente inicial (nombre de la barbería).
- Acceso: usuario `nato` con la contraseña inicial (la conoce el programador).
- **«Recordar usuario y contraseña»** en la pantalla de acceso: los deja
  guardados en el equipo (`data/remembered.json`) para no escribirlos cada vez.
- **«Restaurar usuario»** en la pantalla de acceso: restaura una copia completa
  (datos de citas, clientes, configuración del negocio y credenciales de
  acceso). **Pide la clave maestra**, que sólo conoce el programador.
- `Ctrl+M` — cambiar usuario y contraseña.
- `Ctrl+P` — menú de mantenimiento. La **clave maestra se configura
  automáticamente en el primer arranque**; el mínimo son 4 caracteres.
  - **Cargar datos de demostración**: crea barberos, clientes, citas, caja,
    ventas, puntos y notificaciones de ejemplo. Se borran después con
    «Borrar toda la información».
  - **Borrar toda la información** (`REINICIAR`): borra TODO (clientes,
    barberos, servicios, citas, ventas, caja, puntos, configuración y
    credenciales) y vuelve al inicio de sesión. Antes crea una copia de
    seguridad completa, que puedes restaurar con «Restaurar usuario».

> Los respaldos **no** están aquí: están en **Ajustes → Respaldos**, con una
> única opción («Respaldar datos») que te deja elegir dónde guardar la copia
> completa del programa.

## Clave maestra

- La clave maestra **no aparece escrita** en el código, en la interfaz ni en los
  registros: se almacena ofuscada y sólo se compara su hash (`security.json`).
- Con ella se autoriza: restaurar un usuario desde copia de seguridad y cambiar
  usuario/contraseña de acceso.
- Las operaciones del día a día (clientes, servicios, citas, caja, reportes,
  ajustes del negocio) **no** la piden.

## WhatsApp

- Al **crear una cita** el programa abre WhatsApp automáticamente para avisar al
  cliente.
- El número se toma de las **notas de la cita** (donde el cliente suele dejar su
  teléfono) y, si no está, del teléfono registrado del cliente.
- Si está instalada la **aplicación de escritorio** de WhatsApp se abre directo
  con el número; si no, se abre **WhatsApp Web** (`wa.me/<número>`).

## Impresión de tickets

- Impresión RAW/ESC-POS directa por `winspool.drv` (sin PowerShell ni ventanas).
- Detección automática de papel 58 mm / 80 mm y realineado del texto.
- Ajustes en **Ajustes → Ticket e impresora**: ancho, impresora, logotipo, corte.

## Verificar el código

```
npx vitest run      # pruebas (incluye citas, WhatsApp e impresión reales)
npx tsc --noEmit -p tsconfig.node.json
npx tsc --noEmit -p tsconfig.web.json
npx tsc --noEmit -p tsconfig.shared.json
```

Barber Pro — powered by Nathanael Pacheco · Contáctanos al 986 110 7921 para
desarrollo de sistemas a tu medida.