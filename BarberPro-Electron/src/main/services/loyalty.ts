/**
 * Fidelidad: puntos, recompensas y su historial.
 * Réplica de app/core/services/loyalty_service.py
 */
import * as db from '../database'
import type { Settings } from '../settings'
import type { LoyaltyConfig, LoyaltyLedgerRow, LoyaltyRewardRow } from '@shared/types'
import type { RewardType } from '@shared/constants'

export class LoyaltyService {
  constructor(private readonly settings: Settings) {}

  getConfig(): LoyaltyConfig {
    return {
      enabled: Boolean(this.settings.get('loyalty.enabled', true)),
      pesos_per_point: Number(this.settings.get('loyalty.pesos_per_point', 100)),
      points_per_visit: Number(this.settings.get('loyalty.points_per_visit', 1)),
      point_value: Number(this.settings.get('loyalty.point_value', 1.0)),
      min_redeem: Number(this.settings.get('loyalty.min_redeem', 50))
    }
  }

  updateConfig(config: Record<string, unknown>): LoyaltyConfig {
    const mapping: Record<string, [string, (value: unknown) => unknown]> = {
      enabled: ['loyalty.enabled', (value) => Boolean(value)],
      pesos_per_point: ['loyalty.pesos_per_point', (value) => Number(value)],
      points_per_visit: ['loyalty.points_per_visit', (value) => Number(value)],
      point_value: ['loyalty.point_value', (value) => Number(value)],
      min_redeem: ['loyalty.min_redeem', (value) => Number.parseInt(String(value), 10) || 0]
    }
    const updates: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(config ?? {})) {
      if (key in mapping) {
        const [settingPath, cast] = mapping[key]
        updates[settingPath] = cast(value)
      }
    }
    this.settings.update(updates)
    return this.getConfig()
  }

  /** Puntos ganados en una venta. */
  awardPoints(clientId: number, saleId: number, total: number): number {
    const config = this.getConfig()
    if (!config.enabled) return 0
    const earned =
      Math.floor(Number(total) / Math.max(config.pesos_per_point, 0.01)) +
      Math.floor(config.points_per_visit)
    if (earned <= 0) return 0
    this.addPoints(clientId, earned, saleId, 'Compra')
    return earned
  }

  redeemPoints(clientId: number, points: number, concept: string, saleId?: number | null): void {
    const client = db.one<{ points: number }>('SELECT points FROM clients WHERE id = ?', [clientId])
    if (!client) throw new Error('El cliente no existe.')
    const value = Math.trunc(Number(points))
    if (value <= 0) return
    if (Number(client.points) < value) {
      throw new Error(`El cliente solo tiene ${client.points} puntos disponibles.`)
    }
    this.addPoints(clientId, -value, saleId, concept)
  }

  private addPoints(clientId: number, delta: number, saleId: number | null | undefined, concept: string): void {
    const row = db.one<{ total: number }>(
      'SELECT COALESCE(SUM(delta), 0) AS total FROM loyalty_ledger WHERE client_id = ?',
      [clientId]
    )
    const balance = Number(row?.total ?? 0) + delta
    db.execute(
      `INSERT INTO loyalty_ledger (client_id, sale_id, delta, balance, concept)
       VALUES (?, ?, ?, ?, ?)`,
      [clientId, saleId ?? null, delta, balance, concept]
    )
    db.execute('UPDATE clients SET points = ? WHERE id = ?', [balance, clientId])
  }

  history(clientId: number): LoyaltyLedgerRow[] {
    return db.query<LoyaltyLedgerRow>(
      'SELECT * FROM loyalty_ledger WHERE client_id = ? ORDER BY id DESC LIMIT 200',
      [clientId]
    )
  }

  topClients(limit = 5): Array<{ id: number; name: string; phone: string; points: number }> {
    return db.query('SELECT id, name, phone, points FROM clients ORDER BY points DESC, name LIMIT ?', [
      limit
    ])
  }

  listRewards(includeInactive = true): LoyaltyRewardRow[] {
    let sql = 'SELECT * FROM loyalty_rewards'
    if (!includeInactive) sql += ' WHERE active = 1'
    return db.query<LoyaltyRewardRow>(sql + ' ORDER BY active DESC, points_cost, name')
  }

  saveReward(data: Record<string, unknown>): LoyaltyRewardRow {
    const name = String(data.name ?? '').trim()
    if (!name) throw new Error('La recompensa necesita un nombre.')
    let pointsCost: number
    let value: number
    try {
      pointsCost = Number.parseInt(String(data.points_cost ?? 0), 10)
      value = Number(data.value ?? 0)
    } catch {
      throw new Error('Puntos o valor inválidos.')
    }
    if (!Number.isFinite(pointsCost) || !Number.isFinite(value)) {
      throw new Error('Puntos o valor inválidos.')
    }
    if (pointsCost <= 0) throw new Error('El costo en puntos debe ser mayor a cero.')
    const rewardType = (data.reward_type ?? 'discount') as RewardType
    if (rewardType !== 'discount' && rewardType !== 'free_service') {
      throw new Error('Tipo de recompensa inválido.')
    }
    const serviceId = data.service_id ? Number(data.service_id) : null
    const description = String(data.description ?? '').trim()

    const rewardId = data.id ? Number(data.id) : 0
    if (rewardId) {
      db.execute(
        `UPDATE loyalty_rewards SET name=?, description=?, points_cost=?,
                reward_type=?, value=?, service_id=? WHERE id=?`,
        [name, description, pointsCost, rewardType, value, serviceId, rewardId]
      )
      return db.one<LoyaltyRewardRow>('SELECT * FROM loyalty_rewards WHERE id = ?', [
        rewardId
      ]) as LoyaltyRewardRow
    }
    const newId = db.execute(
      `INSERT INTO loyalty_rewards
         (name, description, points_cost, reward_type, value, service_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, description, pointsCost, rewardType, value, serviceId]
    )
    return db.one<LoyaltyRewardRow>('SELECT * FROM loyalty_rewards WHERE id = ?', [
      newId
    ]) as LoyaltyRewardRow
  }

  setRewardActive(rewardId: number, active: boolean): void {
    db.execute('UPDATE loyalty_rewards SET active = ? WHERE id = ?', [active ? 1 : 0, rewardId])
  }

  deleteReward(rewardId: number): void {
    db.execute('DELETE FROM loyalty_rewards WHERE id = ?', [rewardId])
  }

  /** Valor monetario del descuento que otorga la recompensa. */
  redeemableValue(reward: LoyaltyRewardRow): number {
    if (reward.reward_type === 'free_service') {
      if (reward.value) return Number(reward.value)
      if (reward.service_id) {
        const row = db.one<{ price: number }>('SELECT price FROM services WHERE id = ?', [
          reward.service_id
        ])
        return row ? Number(row.price) : 0.0
      }
      return 0.0
    }
    return Number(reward.value ?? 0)
  }
}