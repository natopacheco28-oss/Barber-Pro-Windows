# Contrato del backend (réplica del bridge Python)

> Documento de referencia de la conversión TypeScript/Electron. Refleja
> `app/bridge/*.py` de la app Python original y se mantiene sincronizado con
> `src/shared/ipc.ts`.

## Convenciones

- Todos los métodos que reportan éxito/error devuelven `{ ok: boolean }`; en
  error incluyen `error: string` (mensaje literal en español). Las consultas
  puras devuelven el dato sin envoltorio.
- Los mensajes de error se muestran tal cual al usuario.
- No hay paginación: límites fijos (ventas recientes 30, top servicios 6, top
  clientes 5, notificaciones 100, historial de cliente 100).

## Canales IPC (dominio:metodo)

### auth:*  (AuthController)
| Canal | Payload | Resultado |
|---|---|---|
| auth:appVersion | — | string |
| auth:currentUser | — | string |
| auth:login | {user, password} | boolean |
| auth:lockedSeconds | — | number |
| auth:changeCredentials | {newUser, newPassword, confirm} | string ("" = ok) |
| auth:needsMasterSetup | — | boolean |
| auth:configureMaster | {password, confirm} | string |
| auth:verifyMaster | {password} | boolean |
| auth:changeMaster | {current, next, confirm} | string |

### maintenance:*
| Canal | Payload | Resultado |
|---|---|---|
| maintenance:backupNow | {label?} | {ok, path, name} / {ok:false, error} |
| maintenance:listBackups | — | [{name, path, size_kb, modified "YYYY-MM-DD HH:MM"}] |
| maintenance:restoreBackup | {path} | {ok, pre_restore, message} |
| maintenance:resetOperational | {confirmation} | requiere "BORRAR" → {ok, backup, deleted, message} |
| maintenance:resetEverything | {confirmation} | requiere "REINICIAR" → {ok, backup, deleted, message} |

### clients:*
- `search {query?}` → lista con `visits`, `total_spent`, `points`, `phone`
- `detail {clientId}` → {ok, client, history[], sales[], loyalty[]} | {ok:false, error:"Cliente no encontrado."}
- `save {id?, name, phone?, notes?}` → {ok, client}
- `remove {clientId}` → {ok}

### barbers:*
- `list {includeInactive?}` → filas de barbers
- `save {…}` → {ok, barber}
- `setActive {barberId, active}` → {ok}
- `remove {barberId}` → {ok}
- `stats` → [{...barbero, cuts_month, revenue_month, commission_month, cuts_total, revenue_total}]

### services:*
- `list {includeInactive?}`, `save`, `setActive`, `remove` (como barberos)

### appointments:*
- `listDay {day "YYYY-MM-DD"}`, `listRange {start,end}`, `upcoming {limit?}`
- `monthCounts {year, month}` → {"YYYY-MM-DD": n} (sin canceladas)
- `detail {appointmentId}` → {ok, appointment} | error "La cita no existe."
- `create {clientId?|newClientName/newClientPhone, serviceIds, barberId, date, time, notes?, discount?}` → {ok, appointment}
- `reschedule {appointmentId, date, time}`, `setStatus {appointmentId, status}`, `remove {appointmentId}`

### cash:*
- `currentSession` → sesión abierta o null
- `openSession {initialFund, openedBy?}` → {ok, session}
- `closeSession {counted, closedBy?, note?}` → {ok, session}
- `summary` → {open, session, by_method[{method,tickets,total}], tickets, total, discounts, movements[], expected_cash}
- `addMovement {type:"in"|"out", concept, amount, method?}` → {ok, movement}
- `salesHistory {limit?}`, `sessionsHistory`, `saleDetail {saleId}`
- `checkout {items, payment_method, client_id?, discount?, reward_id?, paid?, appointment_id?, barber_id?}` → {ok, sale, printed, print_message}

### loyalty:*
- `config` → {enabled, pesos_per_point, points_per_visit, point_value, min_redeem}
- `saveConfig`, `rewards {includeInactive?}`, `saveReward`, `deleteReward`, `setRewardActive`
- `history {clientId}`, `topClients` (top 5)

### notifications:*
- `list {unreadOnly?}` (genera recordatorios antes de listar), `unreadCount`,
  `markRead {notificationId}`, `markAllRead`, `clearRead`

### reports:*
- `summary {period?}` → {period, from, to, tickets, income, avg_ticket, clients, services_done, discounts}
- `incomeByDay {period?}` (defecto 7d), `topServices {period?}` (defecto 30d, límite 6),
  `barberRanking {period?}` (defecto month), `appointmentsByStatus {period?}`, `dashboard`

### settings:*
- `getValue {key}` → valor crudo; `setValue {key, value}` → boolean (nunca lanza)
- `businessProfile` → {name, address, phone, whatsapp, email, currency, currency_symbol, open_time, close_time, default_duration, logo_path}
- `saveBusinessProfile` → {ok} | error "El nombre del negocio es obligatorio."
- `setLogoFromPath {sourcePath}` → {ok, path}
- `ticketSettings` → {footer, header_note, width_chars, printer_name, show_logo, auto_cut, auto_print, open_drawer, printers[]}
- `saveTicketSettings` (ancho: 32 si ≤40, si no 48), `ticketPreview`, `testPrint`, `printSale {saleId}`, `saleTicketText {saleId}`

### whatsapp:*
- `appointmentMessage {appointmentId, kind:"confirm"|"reminder", clientPhone?}` → string
- `openChat {phone, message}` → boolean
- `config`, `saveConfig`

### system:*
- `system:info` → {name, version, description, publisher, url}
- `system:openExternal {url}` → boolean
- `system:readImage {path}` → dataURL (para previsualizar logos)
- `system:pickImage` → {ok, path?}

## Reglas de negocio que debe respetar la UI

- **Citas**: transiciones permitidas
  `scheduled → confirmed|cancelled|no_show`; `confirmed → in_progress|cancelled|no_show|scheduled`;
  `in_progress → completed|cancelled`; `completed → (ninguno)`; `cancelled|no_show → scheduled`.
  Error: `No se puede pasar de «X» a «Y».`
- **Caja**: `checkout` siempre imprime el ticket; la respuesta trae `printed` y
  `print_message` para avisar si falló (la venta ya queda registrada).
- **Fidelidad**: puntos = `floor(total / pesos_per_point) + points_per_visit`.
- **Mantenimiento**: toda operación destructiva crea respaldo previo.
- **Notificaciones**: se generan recordatorios al listar (perezoso, sin temporizador).