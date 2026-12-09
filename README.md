# Barber Pro Windows

Port nativo para Windows de Barber Pro Android. Aplicación independiente: no requiere Android ni una instalación móvil.

## Estado inicial
Base de arquitectura y arranque preparada para desarrollo incremental. Los módulos comerciales deben completarse y probarse antes de declarar una versión de producción.

## Requisitos
Windows 10/11 x64, Python 3.11+, PySide6 y Qt Quick/QML.

## Desarrollo
```powershell
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python main.py
```

## Módulos objetivo
Panel, agenda, clientes, servicios, barberos, citas, caja, fidelidad, reportes por barbero, notificaciones, WhatsApp manual, impresión ESC/POS 58/80 mm, ajustes y respaldos.

## Seguridad
Ctrl+M abre la administración de credenciales de acceso. Ctrl+P abre mantenimiento protegido por clave maestra, configurada en el primer uso. Contraseñas con PBKDF2-HMAC-SHA256 y sal aleatoria. Las credenciales personalizadas se vinculan a una huella local del equipo; si cambia el equipo se restauran las credenciales iniciales. El identificador de hardware es una medida de vinculación local, no una protección invulnerable.

Acceso inicial solicitado: usuario `nato`, contraseña `1208`. Cambia esta contraseña después de instalar. La contraseña no se almacena en texto plano.

## Datos portables
SQLite, ajustes, seguridad, imágenes y respaldos se guardan en `data/` y `backups/` junto al ejecutable.

## Build
GitHub Actions valida sintaxis y genera un artefacto portable de Windows. Esto es una base de desarrollo; no implica que todos los módulos ya estén implementados.
