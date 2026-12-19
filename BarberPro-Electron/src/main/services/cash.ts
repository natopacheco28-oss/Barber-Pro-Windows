/**
 * Caja: sesiones de caja, ventas (cobro) y movimientos.
 * Réplica de app/core/services/cash_service.py
 *
 * Flujo típico:
 * 1. open_session al iniciar el día (fondo inicial).
 * 2. checkout registra cada venta (crea ticket, descuenta puntos si aplica,
 *    genera movimiento de caja si la sesión está abierta).
 * 3. close_session al corte: esperado = fondo + ventas en efectivo +
 *    entradas − salidas; diferencia = contado − esperado.
 */
import * as db from '../database'
import type { LoyaltyService } from './loyalty'
import type {
  CashMovementRow,
  CashSessionRow,
  CheckoutItem,
  LoyaltyRewardRow,
  PaymentMethod,
  SaleDetail,
  SaleItemRow,
  SaleRow
} from '@shared/types'
import { PAYMENT_METHODS } from '@shared/constants'

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export class CashService {
  constructor(private readonly loyalty?: LoyaltyService) {}

  // --------------------------------------------------------------
  // Sesión de caja
  // --------------------------------------------------------------

  currentSession(): CashSessionRow | null {
    return db.one<CashSessionRow>(
      "SELECT * FROM cash_sessions WHERE status = 'open' ORDER BY id DESC LIMIT 1"
    )
  }

  openSession(initialFund: number, openedBy = ''): CashSessionRow {
    if (this.currentSession()) {
      throw new Error('Ya hay una caja abierta. Ciérrala antes de abrir otra.')
    }
    const fund = Number(initialFund)
    if (!Number.isFinite(fund) || fund < 0) {
      throw new Error('El fondo inicial no puede ser negativo.')
    }
    db.execute('INSERT INTO cash_sessions (initial_fund, opened_by) VALUES (?, ?)', [
      fund,
      String(openedBy ?? '').trim()
    ])
    return this.currentSession() as CashSessionRow
  }

  closeSession(counted: number, closedBy = '', note = ''): CashSessionRow {
    const session = this.currentSession()
    if (!session) throw new Error('No hay una caja abierta.')
    const countedValue = Number(counted)
    if (!Number.isFinite(countedValue) || countedValue < 0) {
      throw new Error('El monto contado no puede ser negativo.')
    }
    const expected = this.expectedCash(session.id, session.initial_fund)
    const difference = round2(countedValue - expected)
    db.execute(
      `UPDATE cash_sessions
          SET status = 'closed', closed_at = datetime('now','localtime'),
              counted = ?, expected = ?, difference = ?, closed_by = ?, note = ?
        WHERE id = ?`,
      [
        countedValue,
        expected,
        difference,
        String(closedBy ?? '').trim(),
        String(note ?? '').trim(),
        session.id
      ]
    )
    return db.one<CashSessionRow>('SELECT * FROM cash_sessions WHERE id = ?', [
      session.id
    ]) as CashSessionRow
  }

  private expectedCash(sessionId: number, initialFund: number): number {
    const row = db.one<{ net: number }>(
      `SELECT COALESCE(SUM(CASE WHEN type = 'out' THEN -amount ELSE amount END), 0) AS net
         FROM cash_movements
        WHERE session_id = ? AND method = 'cash'`,
      [sessionId]
    )
    return round2(Number(initialFund) + Number(row?.net ?? 0))
  }

  addMovement(type: string, concept: string, amount: number, method = 'cash'): CashMovementRow {
    if (type !== 'in' && type !== 'out') {
      throw new Error("Tipo de movimiento inválido (usa 'in' o 'out').")
    }
    if (!PAYMENT_METHODS.includes(method as PaymentMethod)) {
      throw new Error('Método de pago inválido.')
    }
    const cleanConcept = String(concept ?? '').trim()
    if (!cleanConcept) throw new Error('El concepto es obligatorio.')
    const value = Number(amount)
    if (!(value > 0)) throw new Error('El monto debe ser mayor a cero.')
    const session = this.currentSession()
    const id = db.execute(
      'INSERT INTO cash_movements (session_id, type, concept, amount, method)' +
        ' VALUES (?, ?, ?, ?, ?)',
      [session ? session.id : null, type, cleanConcept, value, method]
    )
    return db.one<CashMovementRow>('SELECT * FROM cash_movements WHERE id = ?', [
      id
    ]) as CashMovementRow
  }

  movements(sessionId: number): CashMovementRow[] {
    return db.query<CashMovementRow>(
      'SELECT * FROM cash_movements WHERE session_id = ? ORDER BY id',
      [sessionId]
    )
  }

  sessionsHistory(limit = 30): CashSessionRow[] {
    return db.query<CashSessionRow>('SELECT * FROM cash_sessions ORDER BY id DESC LIMIT ?', [
      limit
    ])
  }

  // --------------------------------------------------------------
  // Ventas
  // --------------------------------------------------------------

  /**
   * Registra una venta.
   * items: [{service_id?, name?, quantity, unit_price, barber_id?}]
   */
  checkout(
    items: CheckoutItem[],
    paymentMethod: string,
    clientId: number | null = null,
    discount = 0.0,
    rewardId: number | null = null,
    paid: number | null = null,
    appointmentId: number | null = null,
    barberId: number | null = null
  ): SaleDetail {
    if (!items || items.length === 0) {
      throw new Error('Agrega al menos un servicio a la venta.')
    }
    if (!PAYMENT_METHODS.includes(paymentMethod as PaymentMethod)) {
      throw new Error('Método de pago inválido.')
    }

    const normalized: Array<{
      service_id: number | null
      name: string
      quantity: number
      unit_price: number
      barber_id: number | null
      line_total: number
    }> = []
    let subtotal = 0.0
    for (const item of items) {
      const qty = Number(item.quantity ?? 1)
      const price = Number(item.unit_price ?? 0)
      if (!(qty > 0)) throw new Error('La cantidad debe ser mayor a cero.')
      if (price < 0) throw new Error('El precio no puede ser negativo.')
      let name = String(item.name ?? '').trim()
      const serviceId = item.service_id ? Number(item.service_id) : null
      if (serviceId && !name) {
        const row = db.one<{ name: string }>('SELECT name FROM services WHERE id = ?', [serviceId])
        name = row ? row.name : 'Servicio'
      }
      if (!name) throw new Error('Cada partida necesita un servicio o descripción.')
      const line = round2(qty * price)
      subtotal += line
      normalized.push({
        service_id: serviceId,
        name,
        quantity: qty,
        unit_price: price,
        barber_id: item.barber_id ? Number(item.barber_id) : barberId ? Number(barberId) : null,
        line_total: line
      })
    }
    subtotal = round2(subtotal)

    // Recompensa de fidelidad (descuento o servicio gratis)
    let reward: LoyaltyRewardRow | null = null
    let rewardDiscount = 0.0
    if (rewardId) {
      if (!clientId) {
        throw new Error('Para canjear una recompensa el cliente debe estar identificado.')
      }
      reward = db.one<LoyaltyRewardRow>(
        'SELECT * FROM loyalty_rewards WHERE id = ? AND active = 1',
        [Number(rewardId)]
      )
      if (!reward) throw new Error('La recompensa no existe o está inactiva.')
      const client = db.one<{ points: number }>('SELECT points FROM clients WHERE id = ?', [clientId])
      if (!client || Number(client.points) < Number(reward.points_cost)) {
        throw new Error('El cliente no tiene puntos suficientes.')
      }
      rewardDiscount = this.loyalty
        ? this.loyalty.redeemableValue(reward)
        : Number(reward.value ?? 0)
    }

    let discountValue = Math.max(0, Number(discount ?? 0)) + rewardDiscount
    discountValue = Math.min(discountValue, subtotal)
    const total = round2(subtotal - discountValue)

    const paidValue = paid == null ? total : Number(paid)
    if (paymentMethod === 'cash' && paidValue < total) {
      throw new Error('El efectivo recibido es menor al total.')
    }
    const change = paymentMethod === 'cash' ? round2(paidValue - total) : 0.0

    const session = this.currentSession()

    let saleId = 0
    db.transaction(() => {
      const folioRow = db.one<{ next: number }>(
        'SELECT COALESCE(MAX(folio), 0) + 1 AS next FROM sales'
      )
      const folio = Number(folioRow?.next ?? 1)
      saleId = db.execute(
        `INSERT INTO sales
           (folio, appointment_id, client_id, barber_id, subtotal, discount, total,
            payment_method, paid, change_due, cash_session_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          folio,
          appointmentId,
          clientId,
          normalized[0].barber_id,
          subtotal,
          discountValue,
          total,
          paymentMethod,
          paidValue,
          change,
          session ? session.id : null
        ]
      )
      for (const item of normalized) {
        db.execute(
          `INSERT INTO sale_items
             (sale_id, service_id, service_name, quantity, unit_price, barber_id, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            saleId,
            item.service_id,
            item.name,
            item.quantity,
            item.unit_price,
            item.barber_id,
            item.line_total
          ]
        )
      }
      if (session) {
        db.execute(
          `INSERT INTO cash_movements
             (session_id, type, concept, amount, method, sale_id)
           VALUES (?, 'sale', ?, ?, ?, ?)`,
          [session.id, `Venta folio #${folio}`, total, paymentMethod, saleId]
        )
      }
      let pointsEarned = 0
      if (clientId && this.loyalty) {
        if (reward) {
          this.loyalty.redeemPoints(
            clientId,
            Number(reward.points_cost),
            `Canje: ${reward.name} (folio #${folio})`,
            saleId
          )
        }
        pointsEarned = this.loyalty.awardPoints(clientId, saleId, total)
        db.execute(
          'UPDATE sales SET points_earned = ?, points_redeemed = ? WHERE id = ?',
          [
            pointsEarned,
            reward ? Math.trunc(Number(reward.points_cost)) : 0,
            saleId
          ]
        )
      }
      if (appointmentId) {
        db.execute(
          "UPDATE appointments SET status = 'completed', updated_at = datetime('now','localtime') WHERE id = ?",
          [appointmentId]
        )
      }
    })

    return this.getSale(saleId) as SaleDetail
  }

  getSale(saleId: number): SaleDetail | null {
    const sale = db.one<SaleRow>(
      `SELECT s.*, c.name AS client_name, b.name AS barber_name
         FROM sales s
         LEFT JOIN clients c ON c.id = s.client_id
         LEFT JOIN barbers b ON b.id = s.barber_id
        WHERE s.id = ?`,
      [saleId]
    )
    if (!sale) return null
    const items = db.query<SaleItemRow>(
      `SELECT si.*, b.name AS barber_name
         FROM sale_items si
         LEFT JOIN barbers b ON b.id = si.barber_id
        WHERE si.sale_id = ? ORDER BY si.id`,
      [saleId]
    )
    return { ...sale, items } as unknown as SaleDetail
  }

  salesHistory(limit = 100, start?: string | null, end?: string | null): SaleRow[] {
    let sql = `
      SELECT s.*, c.name AS client_name, b.name AS barber_name
        FROM sales s
        LEFT JOIN clients c ON c.id = s.client_id
        LEFT JOIN barbers b ON b.id = s.barber_id
       WHERE 1 = 1
    `
    const params: unknown[] = []
    if (start) {
      sql += ' AND date(s.created_at) >= date(?)'
      params.push(start)
    }
    if (end) {
      sql += ' AND date(s.created_at) <= date(?)'
      params.push(end)
    }
    sql += ' ORDER BY s.id DESC LIMIT ?'
    params.push(limit)
    return db.query<SaleRow>(sql, params)
  }

  // --------------------------------------------------------------
  // Corte de caja
  // --------------------------------------------------------------

  cutSummary(sessionId?: number | null): Record<string, unknown> {
    let session: CashSessionRow | null
    if (sessionId == null) {
      session = this.currentSession()
      if (!session) return { open: false }
      sessionId = session.id
    }
    session = db.one<CashSessionRow>('SELECT * FROM cash_sessions WHERE id = ?', [sessionId])
    if (!session) return { open: false }
    const byMethod = db.query(
      `SELECT payment_method AS method, COUNT(*) AS tickets, COALESCE(SUM(total), 0) AS total
         FROM sales WHERE cash_session_id = ? GROUP BY payment_method`,
      [sessionId]
    )
    const totals = db.one<{ tickets: number; total: number; discounts: number }>(
      `SELECT COUNT(*) AS tickets, COALESCE(SUM(total), 0) AS total,
              COALESCE(SUM(discount), 0) AS discounts
         FROM sales WHERE cash_session_id = ?`,
      [sessionId]
    )
    const movements = db.query<CashMovementRow>(
      'SELECT * FROM cash_movements WHERE session_id = ? ORDER BY id',
      [sessionId]
    )
    return {
      open: session.status === 'open',
      session,
      by_method: byMethod,
      tickets: totals ? Number(totals.tickets) : 0,
      total: totals ? Number(totals.total) : 0.0,
      discounts: totals ? Number(totals.discounts) : 0.0,
      movements,
      expected_cash: this.expectedCash(session.id, session.initial_fund)
    }
  }
}