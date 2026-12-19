# Especificación de la interfaz (réplica de la app QML original)

> Referencia exacta para reescribir cada pantalla en React 19 + Tailwind CSS 4.
> Tomada de `app/qml/**` de la app Python original. Todos los textos de UI están
> en español y deben reproducirse tal cual.

## Sistema de diseño

### Paleta (usar como tokens Tailwind `bp-*`)

| Token | Hex | Uso |
|---|---|---|
| bg | #f4f6f9 | fondo general |
| surface | #ffffff | tarjetas, inputs |
| surfaceAlt | #f8fafc | fondos topbar, chips inactivos |
| accent | #2563eb | azul de acento (botones, enlaces, precios) |
| accentDark | #1d4ed8 | hover botón primario |
| accentSoft | #dbeafe | fondo seleccionado / toggle |
| gold | #D6A84B | acento terciario (comisiones, puntos, dot calendario) |
| text | #111827 | texto principal |
| textSecondary | #374151 | texto secundario (gris oscuro) |
| border | #e6e9ef | bordes |
| success | #1E9E6E | verde éxito |
| successSoft | #E2F5EC | fondo éxito |
| warning | #E8930C | naranja advertencia |
| warningSoft | #FDEFD4 | fondo advertencia |
| danger | #D84A57 | rojo error |
| dangerSoft | #FBE4E6 | fondo error |

Estados de cita (badges): Pendiente #4778E8 · Confirmada #1E9E6E · En curso #E8930C ·
Completada #6B7688 · Cancelada #D84A57 · No asistió #8B5CF6.

Tiles de color (iconos/círculos): #dbeafe/#2563eb, #fef3c7/#d97706, #dcfce7/#16a34a,
#d1fae5/#059669, #fee2e2/#ef4444, #e2e8f0/#475569.

### Tipografía y formas

- Fuente del sistema. Tamaños (px): 10, 11, 12, 13, 15, 16, 17, 18, 20, 22, 24, 26, 28, 30.
- Tarjetas: radio 14, borde 1px border, padding 16. Inputs/botones: radio 10.
- Botón primario: alto 40, texto 13px bold, padding horizontal 18.
- Input: alto 42, padding 12, borde 1px (accent al enfocar).
- StatCard: alto 96, caja de icono 52×52 radio 14 (fondo accent al 12%), valor 24px bold, subtítulo 11px.
- StatusBadge: alto 22, radio 11 (pill), texto blanco 11px bold centrado.
- Sidebar: ancho 84px, blanca, borde derecho; ítems 76×58 (cuadrado 42×42 radio 12 + etiqueta 11px).
- Topbar: alto 52, fondo #f8fafc, línea inferior border; márgenes 24.

### Formato de moneda

`$` + 2 decimales + coma de miles: `$1,500.00` (siempre con `$`).

### Fe/horas

`starts_at` = "YYYY-MM-DD HH:MM". Hora = `substring(11,16)`; fecha+hora =
`substring(0,16)`; historial de ventas = `created_at.substring(5,16)`.
Meses en español (["Enero",…,"Diciembre"]); días ["domingo",…,"sábado"] minúscula
(saludo del Dashboard, p. ej. "lunes 14 de diciembre, 2026").

## Shell

- **Páginas** (orden): dashboard, agenda, clients, services, barbers, cash,
  loyalty, reports, notifications, settings.
- **Sidebar**: Inicio 🏠 · Agenda 📅 · Clientes 👥 · Servicios ✂️ · Más ☰
  (activo: fondo #d7f3e4, icono/etiqueta #0f5132; hover #f4f6f9; inactivo
  icono #111827, etiqueta #6b7280).
- **Topbar**: nombre del negocio (16px bold), si está vacío **"Barber tizimin"**;
  a la derecha 🔔 (notificaciones) y ⚙️ (ajustes), color #4b5563.
- **Panel "Más"** (overlay, z alto): grid 3 columnas de tiles con círculo 40×40 y
  título 12px: Barberos 💈, Caja 💵, Fidelidad ⭐, Reportes 📊, Notificaciones 🔔,
  Ajustes ⚙️, Cerrar sesión ⏻, Nueva cita +, Cobrar 🧾. Cerrar sesión: vuelve al
  login, reinicia usuario a "nato".
- **Atajos**: Ctrl+M → "Cambiar usuario y contraseña"; Ctrl+P → "Mantenimiento".

## Login

Columna centrada (ancho 380): logo 96×96; "BARBER PRO" 28px bold;
"Administración profesional de barberías"; campo **Usuario** (defecto "nato") y
**Contraseña** (Enter = entrar); error en danger: "Usuario o contraseña
incorrectos."; botón "Iniciar sesión". Al entrar se recalcula el asistente:
`firstRun = business.configured !== true`.

## Asistente inicial

Logo 104×104; "¡Bienvenido a Barber Pro!" (24px bold); "Configura tu negocio para
empezar."; **Nombre de la barbería ***, **Teléfono del negocio**, **Dirección**;
error "El nombre es obligatorio."; botón "Crear negocio".

## Diálogos globales

1. **Ctrl+M "Cambiar usuario y contraseña"**: "Nuevo usuario", "Nueva contraseña",
   "Repetir contraseña" (passwords). OK → changeCredentials; texto devuelto se
   muestra como error sin cerrar; "" = cierra y limpia.
2. **Ctrl+P "Mantenimiento"** (pasos verify/setup/menu):
   - setup: "Configura la clave maestra inicial (mínimo 4 caracteres)." + campos
     "Nueva clave maestra" / "Repetir clave maestra"; botones "Cancelar"/"Crear clave".
   - verify: "Introduce la clave maestra para acceder al menú de mantenimiento." +
     campo "Clave maestra"; "Cancelar"/"Acceder"; error "Clave incorrecta.".
   - menú: aviso warning "Operaciones destructivas: se crea un respaldo automático
     antes de cada acción." · **"Respaldar ahora…"** → okText "Respaldo creado: {name}"
     · **"Ver respaldos"** · **"Cambiar clave maestra"** · bloque parcial con texto
     "Borra citas, ventas y caja. Conserva negocio, catálogo, barberos y clientes.
     Escribe BORRAR y luego presiona el botón.", campo "Escribe BORRAR", botón
     **"Restablecer datos operativos"** (habilitado solo si el texto es BORRAR)
     · bloque total "Borra TODO: clientes, barberos, servicios, citas, ventas,
     caja, puntos, configuración y clave maestra. Escribe REINICIAR y luego
     presiona el botón rojo.", campo "Escribe REINICIAR", botón danger
     **"Borrar TODA la información"**; al completar el reset total se cierra y hace
     logout. Botón "Cerrar".
3. **"Cambiar clave maestra"**: "La clave maestra protege el menú de mantenimiento
   (Ctrl+P)."; "Clave maestra actual", "Nueva clave maestra (mínimo 4 caracteres)",
   "Repetir nueva clave maestra"; éxito "Clave maestra actualizada.".
4. **"Respaldos disponibles"**: lista con nombre + "{modified} · {size_kb} KB" y
   botón "Restaurar"; tras restaurar: "Restaurado. Reinicias el programa." /
   "Restaurado. Reinicia el programa.".

## Dashboard ("Inicio")

- Saludo: avatar "BP" 36×36 (#182234, borde #cbd5e1, texto #facc15) + "Buenos días"
  (12px) + fecha larga en español (15px bold).
- Tarjeta **"Ingresos de hoy"**: alto 86, gradiente #1d5fd6→#3874e8, 💵 + valor
  26px bold blanco (money(income_today)).
- 6 métricas (grid 3 col): **Citas hoy** 📅 (todayList.length) · **Pendientes** ⏳
  (citas scheduled) · **Confirmadas** ✓ · **Finalizadas** ✔ · **Canceladas** ✕ ·
  **Clientes** 👥 (stats.clients).
- **"Accesos rápidos"** (grid 4 col, tarjetas 80 alto): **Nueva cita** +, **Atención
  rápida** ⚡, **Cliente** 👤+, **Cobrar** 🧾, **Agenda** 📅, **Reportes** 📊.
- **Diálogo "Atención rápida"** (ancho 520): "Corte sin cita. El nombre del cliente
  no es obligatorio." · servicios como botones conmutables "nombre · $precio" ·
  "Barbero (opcional)" / "Cliente (opcional)" (combos con "— Sin barbero —" /
  "— Sin cliente —") · "Pago" (Efectivo/Tarjeta/Transferencia) · "Descuento $" ·
  "Total" · botón "Cobrar {total}"; validación "Selecciona al menos un servicio.";
  éxito "Venta registrada — folio #{folio} · {total} · Ticket impreso".
- **Diálogo "Cobro rápido"** (ancho 400): "Cobra solo el importe. No hace falta
  cliente ni cita." · "Costo $" (placeholder "0.00") · "Concepto (opcional)"
  (placeholder "Cobro") · "Pago" · botón "Cobrar"; error "Escribe el costo a cobrar."

## Agenda

- Panel izquierdo (ancho 372): calendario con ‹ › y "Diciembre 2026"; días L M M J V S D;
  seleccionado = accent; día con citas = punto dorado 6×6; botón "Hoy".
- Derecha: título "Citas del {día}" + botón "+ Nueva cita"; tarjetas de cita (alto 74):
  hora 20px bold accent · cliente 15px bold · servicios 11px · barbero · total ·
  StatusBadge · botón "Ver". Vacío: "Sin citas este día. Toca «+ Nueva cita» para
  agendar una."
- **Diálogo "Cita"** (detalle): cliente 20px bold, servicios, "Fecha:",
  "Barbero:", "Teléfono:", "Total:" · botones "Confirmar" (scheduled), "Iniciar"
  (confirmed), "Finalizar" (in_progress/confirmed), "WhatsApp", "Cancelar cita"
  (danger, scheduled/confirmed/in_progress), "No asistió" (scheduled/confirmed),
  "Cerrar" · menú WhatsApp: "Enviar confirmación" / "Enviar recordatorio"; si el
  teléfono no es válido, toast "El cliente no tiene un teléfono válido.".
- **Diálogo "Nueva cita"** (ancho 560): combo "➕ Cliente nuevo…" + clientes
  ("nombre · teléfono"); si es nuevo: "Nombre del cliente nuevo" + "Teléfono
  (WhatsApp)"; "Barbero" (nombre · especialidad); lista de servicios con checkbox,
  "N min · $precio"; resumen "Duración: X min · Total: $Y"; "Fecha"
  (AAAA-MM-DD), "Hora" (HH:MM), "Descuento $"; "Notas (opcional)"; botones
  "Cancelar"/"Crear cita". Errores literales del backend.

## Clientes

- Izquierda (ancho 400): título "Clientes" + "+ Nuevo"; buscador "Buscar por nombre
  o teléfono…" (búsqueda en vivo); filas (alto 64) con avatar (inicial, fondo
  accent), nombre, "{teléfono|sin teléfono} · {points} pts", "{visits} visitas".
- Derecha: nombre 20px bold, "{teléfono|Sin teléfono}", botones "Editar"/"WhatsApp"
  ("Hola {nombre}"); métricas **Visitas**, **Total gastado**, **Puntos**;
  "Historial de visitas" (fecha, servicios, barbero) o "Aún no hay visitas
  registradas."; botón danger "Eliminar cliente". Sin selección: "Selecciona un
  cliente para ver su detalle".
- Diálogo cliente: "Nuevo cliente"/"Editar cliente" · "Nombre *", "Teléfono
  (WhatsApp)", "Notas" · "Guardar".
- Diálogo eliminar: "¿Eliminar a {nombre}?\nSe borrará su historial de puntos y se
  desvinculará de sus citas y ventas." · botones "Cancelar"/"Eliminar".

## Barberos

- Título + "+ Nuevo barbero"; texto "Productividad del mes en curso: cortes,
  ingresos y comisión estimada."; grid de tarjetas (cellWidth ≥300, alto 210,
  opacidad 0.55 si inactivo): avatar con color del barbero, nombre, especialidad
  ("Barbero" si vacía), cortes (mes), ingresos (mes), comisión, "N cortes
  históricos", botones "Editar"/"Desactivar|Activar"/"Eliminar".
- Diálogo: "Nombre *", "Teléfono", "Especialidad (ej. cortes clásicos, barba)",
  "Tipo de comisión" ("% del ticket"/"$ fijo por corte"), "Comisión" (defecto 10),
  "Color identificador (#4778E8)".
- Eliminar: "¿Eliminar a {nombre}?\nSi tiene historial de citas o ventas solo se
  desactivará." (error del backend en warning).

## Servicios

- Título + "+ Nuevo servicio"; tabla sin header nativo: cabecera "SERVICIO",
  "DURACIÓN", "PRECIO", "ESTADO" (+ acciones); filas (alto 54, alternando blanco/bg):
  nombre (gris si inactivo) + descripción, "{duration} min", "{precio}", pill
  "Activo"/"Inactivo", botones "Editar"/"Pausar|Activar".
- Diálogo: "Nombre del servicio *", "Descripción (opcional)", "Precio ($)"
  (placeholder "0.00"), "Duración (min)" (placeholder "30").

## Caja

- Título "Caja" + pill "CAJA ABIERTA" (successSoft) / "CAJA CERRADA" (warningSoft).
- **Sin sesión**: tarjeta "Abrir caja" con "Fondo inicial $" (defecto 500),
  "Responsable", botón "Abrir caja".
- **Con sesión**: izquierda (ancho 400) "Cobrar" con botones de servicio
  ("nombre\n$precio"), "Barbero (opcional)", "Cliente (opcional)", "Pago";
  derecha tarjeta "Ticket" con carrito (nombre, precio, "× N", ✕), "Descuento $",
  "TOTAL" + money(total), pista "Efectivo: ingresa el monto recibido al cobrar." /
  "Pago con tarjeta/transferencia", botón "Cobrar {total}".
- **"Corte de caja (sesión actual)"**: "Fondo inicial: $X"; nota "Entradas/salidas
  e ingresos en efectivo se calculan al cerrar."; campo "Efectivo contado $" +
  "Cerrar caja" (mensaje "Caja cerrada. Esperado: $X · Diferencia: $Y");
  "Monto $" + "Concepto (ej. compra de insumos)" + "Entrada"/"Salida".
- **"Ventas recientes"**: filas "#folio", fecha, cliente, método, total.
- Barra de mensajes (auto-ocultado 4 s): éxito/error.

## Fidelidad

- Título "Fidelidad y recompensas".
- **"Configuración del programa"** (ancho 420): switch "Programa activo", "Pesos por
  punto", "Puntos por visita", "Valor de 1 punto ($)", "Mínimo para canjear",
  botón "Guardar configuración" (ok "Guardado ✓" 2.5 s).
- **"Clientes con más puntos"**: nombre + "{points} pts" (gold); vacío "Aún no hay
  puntos acumulados."
- **"Catálogo de recompensas"**: "+ Nueva recompensa"; filas nombre + subtítulo
  ("Servicio gratis · " o "Descuento de $X · " + "{puntos} puntos"), botones
  "Editar"/"Pausar|Activar"/"✕" (sin confirmación); vacío "Sin recompensas. Crea la
  primera para fidelizar clientes."
- Diálogo recompensa: "Nombre (ej. Corte gratis)", "Descripción (opcional)", tipo
  ("Descuento $"/"Servicio gratis"), "Valor $", "Costo en puntos".

## Reportes

- Título + conmutadores "Hoy"/"7 días"/"30 días"/"Este mes"/"Mes anterior".
- 4 StatCards: **Ingresos** 💵, **Tickets** 🧾 (subtítulo "Ticket prom. $X"),
  **Clientes atendidos** 👤, **Servicios realizados** ✂.
- **"Ingresos por día"**: gráfica de barras (#4778E8, radio 4, etiqueta mm-dd);
  sin datos "Sin ventas en el período".
- **"Servicios más vendidos"** (ancho 320): nombre, "× N", $revenue; vacío "Sin
  ventas aún."
- **"Comparativa de barberos"**: cabecera "BARBERO","CORTES","INGRESOS","COMISIÓN";
  comisión bold gold; vacío "Aún no hay ventas registradas en el período.".

## Notificaciones

- Título + switch "Solo sin leer" + "Marcar todas como leídas" + "Borrar leídas".
- Filas (alto 72, no leídas con fondo accentSoft): punto (accent/border), título,
  cuerpo 11px, fecha 10px, botón "Leída"/"✓".
- Vacío: "Sin notificaciones. Las citas próximas generarán recordatorios automáticos."

## Ajustes

Toast propio (auto-ocultado 3.5 s).
- **"Datos del negocio"**: círculo 84×84 con logo o "✂" 30px accent; botón "Cambiar
  logotipo…" (diálogo de archivo, "Seleccionar logotipo"); texto "PNG o JPG. Se
  imprimirá en blanco y negro."; "Nombre comercial *", "Teléfono", "WhatsApp",
  "Correo", "Dirección", "Moneda (MXN)"; "Abre" (09:00), "Cierra" (20:00),
  "Duración por defecto (min)" (30); botón "Guardar datos del negocio".
- **"Ticket e impresora térmica"**: "Ancho de papel" ("58 mm (32 columnas)" /
  "80 mm (48 columnas)"), "Impresora" (lista o "(predeterminada de Windows)");
  "Nota bajo el nombre del negocio (opcional)"; "Mensaje al pie del ticket";
  switches "Imprimir logotipo" y "Corte automático de papel"; botones "Guardar
  ticket", "Vista previa" (diálogo con texto monoespaciado Consolas), "Imprimir
  prueba".
- **"Notificaciones y recordatorios"**: switch "Recordatorios de citas", campo de
  minutos ("Avisar con (minutos de anticipación):"), botón "Guardar".
- **"WhatsApp (recordatorios manuales)"**: texto explicativo con variables;
  "Clave de país"; "Plantilla de confirmación"; "Plantilla de recordatorio";
  botón "Guardar plantillas".