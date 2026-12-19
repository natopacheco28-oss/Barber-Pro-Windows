# Cómo probar Barber Pro (versión TypeScript/Electron)

## 1. Portable ya descomprimido (recomendado)

1. Abre la carpeta `dist\Barber Pro V1.3.0\` del proyecto.
2. Ejecuta `Barber Pro.exe` (doble clic). **No aparece ninguna ventana de
   consola**.
3. La primera vez aparece el **asistente inicial**: escribe el nombre de tu
   barbería y pulsa «Crear negocio».
4. Entra con usuario `nato` y la contraseña inicial (la conoce el programador) o
   marca «Recordar usuario y contraseña».

## 2. Instalador

1. Ejecuta `dist\Barber Pro V1.3.0-Setup.exe`.
2. Elige la carpeta de instalación (por defecto tu perfil de usuario) y acepta.
3. Abre «Barber Pro» desde el acceso directo del escritorio o el menú Inicio.

## 3. Traer tus datos actuales (sin perder nada)

La base de datos es la misma (`barber_pro.db`, mismo esquema), así que puedes
copiar tal cual tus carpetas `data\` y `backups\` de la versión anterior dentro de
la carpeta donde está el `.exe` nuevo (reemplazando las que se crearon vacías).
Clientes, barberos, servicios, citas, ventas, caja, puntos y ajustes aparecerán
igual. Las credenciales de login también se mantienen (mismo equipo).

La app crea `data\` y `backups\` **junto al ejecutable**, así que evita
instalarla en carpetas protegidas.

## 4. Qué revisar

- **Inicio**: KPIs del día y accesos rápidos.
- **Agenda**: calendario, «+ Nueva cita» (detecta barbero ocupado), botón «Ver»
  para confirmar/iniciar/finalizar y enviar WhatsApp.
- **Clientes**: buscar, crear, editar, eliminar, historial y WhatsApp.
- **Caja**: abrir caja, cobrar (imprime ticket si hay impresora térmica),
  movimientos de entrada/salida y cerrar caja.
- **Reportes**, **Fidelidad**, **Notificaciones**, **Ajustes**.
- `Ctrl+M` (cambiar usuario/contraseña) y `Ctrl+P` (mantenimiento: respaldos y
restablecer, con la clave maestra).
- Imprimir: en Ajustes → «Imprimir prueba» con la impresora térmica seleccionada.
- **Probar con datos de ejemplo**: pulsa `Ctrl+P` (clave maestra)
  «Cargar datos de demostración». Crea barberos, clientes, citas, caja, ventas,
  puntos y notificaciones para que todas las pantallas tengan contenido.
  Cuando termines, bórralos con «Restablecer datos operativos» (conserva
  catálogo y clientes) o con «Borrar TODA la información» (programa como nuevo,
  listo para el cliente).

## 5. Ejecutar desde el código (opcional, solo desarrollo)

```bat
desarrollo.bat
```

Esto abre una ventana de consola de desarrollo: es para programar, no para usar
la aplicación. Para usarla, ejecuta el `.exe` como en los pasos 1 o 2.

## 6. Verificación automática incluida

```bat
verificar.bat
```

Comprueba tipos, 17 pruebas de paridad contra la versión Python original
(tickets ESC/POS idénticos byte a byte, servicios, seguridad, respaldos) y el
arranque real de la aplicación.
