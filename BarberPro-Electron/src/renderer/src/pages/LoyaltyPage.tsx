/** Fidelidad y recompensas (réplica de la pantalla «Fidelidad» de la app QML). */
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import {
  Button,
  EmptyState,
  Field,
  Modal,
  SectionCard,
  Select,
  Switch,
  TextArea,
  TextInput
} from '../components/ui'
import { digitsOnly, money, numeric } from '../lib/format'
import { REWARD_TYPE_LABEL } from '../lib/status'
import type { LoyaltyRewardRow } from '@shared/types'
import type { RewardType } from '@shared/constants'

/** Configuración del programa (forma de `loyalty:config`). */
interface LoyaltyConfig {
  enabled: boolean
  pesos_per_point: number
  points_per_visit: number
  point_value: number
  min_redeem: number
}

interface LoyaltyConfigState {
  enabled: boolean
  pesos_per_point: string
  points_per_visit: string
  point_value: string
  min_redeem: string
}

interface RewardDraft {
  id: number | null
  name: string
  description: string
  rewardType: RewardType
  value: string
  pointsCost: string
}

type TopClient = Awaited<ReturnType<typeof api.loyalty.topClients>>[number]

const DEFAULT_CONFIG: LoyaltyConfigState = {
  enabled: true,
  pesos_per_point: '100',
  points_per_visit: '1',
  point_value: '1',
  min_redeem: '50'
}

const NEW_REWARD: RewardDraft = {
  id: null,
  name: '',
  description: '',
  rewardType: 'discount',
  value: '0',
  pointsCost: '50'
}

export function LoyaltyPage(): React.JSX.Element {
  const [config, setConfig] = useState<LoyaltyConfigState>(DEFAULT_CONFIG)
  const [configError, setConfigError] = useState('')
  const [saved, setSaved] = useState(false)
  const [top, setTop] = useState<TopClient[]>([])
  const [rewards, setRewards] = useState<LoyaltyRewardRow[]>([])
  const [draft, setDraft] = useState<RewardDraft | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!saved) return
    const timer = window.setTimeout(() => setSaved(false), 2500)
    return () => window.clearTimeout(timer)
  }, [saved])

  const loadTop = useCallback(async (): Promise<void> => {
    try {
      setTop(await api.loyalty.topClients())
    } catch {
      setTop([])
    }
  }, [])

  const loadRewards = useCallback(async (): Promise<void> => {
    try {
      setRewards(await api.loyalty.rewards())
    } catch {
      setRewards([])
    }
  }, [])

  const loadConfig = useCallback(async (): Promise<void> => {
    try {
      const current = (await api.loyalty.config()) as LoyaltyConfig
      setConfig({
        enabled: Boolean(current.enabled),
        pesos_per_point: String(current.pesos_per_point ?? 100),
        points_per_visit: String(current.points_per_visit ?? 1),
        point_value: String(current.point_value ?? 1),
        min_redeem: String(current.min_redeem ?? 50)
      })
    } catch {
      // Si falla la lectura se conservan los valores por defecto.
    }
  }, [])

  useEffect(() => {
    void loadConfig()
    void loadTop()
    void loadRewards()
  }, [loadConfig, loadTop, loadRewards])

  const saveConfig = async (): Promise<void> => {
    const result = await api.loyalty.saveConfig({
      enabled: config.enabled,
      pesos_per_point: Number(config.pesos_per_point || 0),
      points_per_visit: Number(config.points_per_visit || 0),
      point_value: Number(config.point_value || 0),
      min_redeem: Number(config.min_redeem || 0)
    })
    if (!result.ok) {
      setConfigError(result.error ?? 'No se pudo guardar la configuración.')
      setSaved(false)
      return
    }
    setConfigError('')
    setSaved(true)
  }

  const openNewReward = (): void => {
    setError('')
    setDraft({ ...NEW_REWARD })
  }

  const openEditReward = (reward: LoyaltyRewardRow): void => {
    setError('')
    setDraft({
      id: reward.id,
      name: reward.name ?? '',
      description: reward.description ?? '',
      rewardType: reward.reward_type ?? 'discount',
      value: String(reward.value ?? 0),
      pointsCost: String(reward.points_cost ?? 0)
    })
  }

  const toggleReward = async (reward: LoyaltyRewardRow): Promise<void> => {
    try {
      await api.loyalty.setRewardActive(reward.id, !reward.active)
    } catch {
      // El backend responde por IPC; si falla la marcación solo se omite.
    }
    await loadRewards()
  }

  const removeReward = async (rewardId: number): Promise<void> => {
    try {
      await api.loyalty.deleteReward(rewardId)
    } catch {
      // Sin diálogo de confirmación: se borra directamente.
    }
    await loadRewards()
  }

  const saveReward = async (): Promise<void> => {
    if (!draft) return
    const result = await api.loyalty.saveReward({
      id: draft.id,
      name: draft.name,
      description: draft.description,
      reward_type: draft.rewardType,
      value: Number(draft.value || 0),
      points_cost: Number(draft.pointsCost || 0)
    })
    if (!result.ok) {
      setError(result.error ?? 'No se pudo guardar la recompensa.')
      return
    }
    setDraft(null)
    setError('')
    await loadRewards()
  }

  const rewardSubtitle = (reward: LoyaltyRewardRow): string =>
    (reward.reward_type === 'free_service'
      ? 'Servicio gratis · '
      : `Descuento de ${money(reward.value)} · `) + `${reward.points_cost} puntos`

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="mx-auto flex w-full max-w-[980px] min-h-0 flex-1 flex-col gap-2.5">
        <h1 className="shrink-0 text-[18px] font-bold tracking-[-0.02em] text-bp-text">
          Fidelidad y recompensas
        </h1>

        <div className="flex min-h-0 flex-1 gap-3 overflow-y-auto xl:flex-row xl:items-start">
          <SectionCard title="Configuración del programa" className="w-full max-w-[420px]">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3 rounded-[12px] bg-bp-surfaceAlt/70 px-3 py-2.5">
                <span className="text-[13px] font-bold text-bp-text">Programa activo</span>
                <Switch
                  checked={config.enabled}
                  onChange={(value) => setConfig({ ...config, enabled: value })}
                  label="Programa activo"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Pesos por punto">
                  <TextInput
                    value={config.pesos_per_point}
                    onChange={(event) =>
                      setConfig({ ...config, pesos_per_point: numeric(event.target.value) })
                    }
                    placeholder="100"
                    inputMode="decimal"
                  />
                </Field>
                <Field label="Puntos por visita">
                  <TextInput
                    value={config.points_per_visit}
                    onChange={(event) =>
                      setConfig({ ...config, points_per_visit: digitsOnly(event.target.value) })
                    }
                    placeholder="1"
                    inputMode="numeric"
                  />
                </Field>
                <Field label="Valor de 1 punto ($)">
                  <TextInput
                    value={config.point_value}
                    onChange={(event) =>
                      setConfig({ ...config, point_value: numeric(event.target.value) })
                    }
                    placeholder="1.00"
                    inputMode="decimal"
                  />
                </Field>
                <Field label="Mínimo para canjear">
                  <TextInput
                    value={config.min_redeem}
                    onChange={(event) =>
                      setConfig({ ...config, min_redeem: digitsOnly(event.target.value) })
                    }
                    placeholder="50"
                    inputMode="numeric"
                  />
                </Field>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button className="h-12" onClick={() => void saveConfig()}>
                  Guardar configuración
                </Button>
                {saved ? (
                  <span className="text-[11px] font-bold text-bp-success">Guardado ✓</span>
                ) : null}
              </div>

              {configError ? (
                <p className="text-[11px] text-bp-danger">{configError}</p>
              ) : null}
            </div>
          </SectionCard>

          <SectionCard title="Clientes con más puntos" className="min-w-0 flex-1">
            {top.length === 0 ? (
              <EmptyState>Aún no hay puntos acumulados.</EmptyState>
            ) : (
              <div className="bp-stagger flex flex-col gap-2">
                {top.map((client) => (
                  <div
                    key={client.id}
                    className="flex items-center gap-3 rounded-[12px] border border-bp-border/60 bg-bp-surfaceAlt/60 px-3 py-2.5 transition-colors hover:border-bp-accent/30 hover:bg-bp-accentSoft"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-bp-gold" />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-bp-text">
                      {client.name}
                    </span>
                    <span className="shrink-0 text-[13px] font-bold text-bp-gold">
                      {client.points} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        <SectionCard
          title="Catálogo de recompensas"
          action={
            <Button className="h-12" onClick={openNewReward}>
              + Nueva recompensa
            </Button>
          }
        >
          {rewards.length === 0 ? (
            <EmptyState>Sin recompensas. Crea la primera para fidelizar clientes.</EmptyState>
          ) : (
            <div className="bp-stagger flex flex-col gap-2.5">
              {rewards.map((reward) => (
                <div
                  key={reward.id}
                  className={[
                    'flex h-14 items-center gap-3 rounded-[16px] border border-bp-border/70 bg-white px-4 shadow-card transition-shadow',
                    reward.active ? 'hover:border-bp-accent/30 hover:shadow-raised' : 'opacity-[0.55]'
                  ].join(' ')}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-bp-text">{reward.name}</p>
                    <p className="truncate text-[11px] text-bp-textSecondary">
                      {rewardSubtitle(reward)}
                    </p>
                  </div>
                  <Button
                    variant="subtle"
                    className="h-9! px-3.5!"
                    onClick={() => openEditReward(reward)}
                  >
                    Editar
                  </Button>
                  <Button
                    variant="subtle"
                    className="h-9! px-3.5!"
                    onClick={() => void toggleReward(reward)}
                  >
                    {reward.active ? 'Pausar' : 'Activar'}
                  </Button>
                  <Button
                    variant="danger"
                    className="h-9! w-10! px-0!"
                    aria-label="Eliminar recompensa"
                    onClick={() => void removeReward(reward.id)}
                  >
                    ✕
                  </Button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {draft ? (
        <Modal
          open
          title={draft.id ? 'Editar recompensa' : 'Nueva recompensa'}
          onClose={() => setDraft(null)}
          width={420}
          footer={
            <>
              <Button variant="subtle" onClick={() => setDraft(null)}>
                Cancelar
              </Button>
              <Button onClick={() => void saveReward()}>Guardar</Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <Field label="Nombre (ej. Corte gratis)">
              <TextInput
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="Corte gratis"
              />
            </Field>
            <Field label="Descripción (opcional)">
              <TextArea
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tipo">
                <Select
                  value={draft.rewardType}
                  onChange={(event) =>
                    setDraft({ ...draft, rewardType: event.target.value as RewardType })
                  }
                >
                  <option value="discount">{REWARD_TYPE_LABEL.discount}</option>
                  <option value="free_service">{REWARD_TYPE_LABEL.free_service}</option>
                </Select>
              </Field>
              <Field label="Valor $">
                <TextInput
                  value={draft.value}
                  onChange={(event) => setDraft({ ...draft, value: numeric(event.target.value) })}
                  placeholder="0.00"
                  inputMode="decimal"
                  className="max-w-[110px]"
                />
              </Field>
            </div>
            <Field label="Costo en puntos">
              <TextInput
                value={draft.pointsCost}
                onChange={(event) =>
                  setDraft({ ...draft, pointsCost: digitsOnly(event.target.value) })
                }
                placeholder="100"
                inputMode="numeric"
              />
            </Field>
            {error ? <p className="text-[11px] text-bp-danger">{error}</p> : null}
          </div>
        </Modal>
      ) : null}
    </div>
  )
}