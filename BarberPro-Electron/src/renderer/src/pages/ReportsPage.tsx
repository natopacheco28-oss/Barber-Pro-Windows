/** Reportes e indicadores (réplica de ReportsPage.qml de la app original). */
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { EmptyState, SectionCard, StatCard } from '../components/ui'
import { money, shortDay } from '../lib/format'
import type { ReportsSummary } from '@shared/types'

interface IncomeDay {
  day: string
  total: number
  tickets: number
}

interface TopService {
  name: string
  times: number
  revenue: number
}

interface BarberRankRow {
  barber_id: number
  name: string
  cuts: number
  revenue: number
  commission: number
}

interface PeriodDef {
  value: string
  label: string
}

const PERIODS: PeriodDef[] = [
  { value: 'today', label: 'Hoy' },
  { value: '7d', label: '7 días' },
  { value: '30d', label: '30 días' },
  { value: 'month', label: 'Este mes' },
  { value: 'prev_month', label: 'Mes anterior' }
]

export function ReportsPage(): React.JSX.Element {
  const [period, setPeriod] = useState('month')
  const [summary, setSummary] = useState<ReportsSummary | null>(null)
  const [income, setIncome] = useState<IncomeDay[]>([])
  const [topServices, setTopServices] = useState<TopService[]>([])
  const [ranking, setRanking] = useState<BarberRankRow[]>([])

  const refresh = useCallback(async (activePeriod: string): Promise<void> => {
    try {
      const [summaryData, incomeData, serviceData, rankingData] = await Promise.all([
        api.reports.summary(activePeriod),
        // Como en la app original, «Hoy» grafica la semana para tener barras.
        api.reports.incomeByDay(activePeriod === 'today' ? '7d' : activePeriod),
        api.reports.topServices(activePeriod),
        api.reports.barberRanking(activePeriod)
      ])
      setSummary(summaryData)
      setIncome(incomeData)
      setTopServices(serviceData)
      setRanking(rankingData)
    } catch {
      // Si el backend falla, la página se queda en ceros.
    }
  }, [])

  useEffect(() => {
    void refresh(period)
  }, [period, refresh])

  const maxIncome = Math.max(1, ...income.map((point) => point.total))

  const barHeight = (total: number): number => {
    if (total <= 0) return 0
    return Math.max(2, Math.round((total / maxIncome) * 100))
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex min-h-0 flex-1 flex-col gap-2.5">
        {/* ---- Título y conmutadores de período ---- */}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 flex-1 text-[18px] font-bold tracking-[-0.02em] text-bp-text">
            Reportes
          </h1>
          <div className="flex flex-wrap items-center gap-1.5">
            {PERIODS.map((option) => {
              const active = period === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setPeriod(option.value)}
                  className={[
                    'inline-flex h-9 items-center rounded-full border px-3.5 text-[12px] transition-colors',
                    active
                      ? 'border-transparent bg-bp-accent font-bold text-white shadow-[0_1px_2px_rgb(38_58_91/0.28),0_8px_20px_-12px_rgb(71_120_232/0.9)]'
                      : 'border-bp-border bg-white font-semibold text-bp-textSecondary hover:border-bp-accent/40 hover:bg-bp-accentSoft hover:text-bp-accentDeep'
                  ].join(' ')}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* ---- Indicadores ---- */}
        <div className="bp-stagger grid grid-cols-2 gap-3.5 sm:grid-cols-4">
          <StatCard icon="💵" title="Ingresos" value={money(summary?.income ?? 0)} tone="green" />
          <StatCard
            icon="🧾"
            title="Tickets"
            value={String(summary?.tickets ?? 0)}
            tone="blue"
            subtitle={`Ticket prom. ${money(summary?.avg_ticket ?? 0)}`}
          />
          <StatCard
            icon="👤"
            title="Clientes atendidos"
            value={String(summary?.clients ?? 0)}
            tone="gold"
          />
          <StatCard
            icon="✂"
            title="Servicios realizados"
            value={String(summary?.services_done ?? 0)}
            tone="emerald"
          />
        </div>

        {/* ---- Ingresos por día y servicios más vendidos ---- */}
        <div className="grid min-h-0 flex-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <SectionCard title="Ingresos por día">
            {income.length === 0 ? (
              <div className="flex h-[150px] items-center justify-center text-[13px] text-bp-textSecondary">
                Sin ventas en el período
              </div>
            ) : (
              <div className="flex h-[150px] items-end gap-1.5">
                {income.map((point) => (
                  <div
                    key={point.day}
                    className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                  >
                    <div className="flex w-full max-w-[36px] flex-1 items-end">
                      <div
                        className="w-full rounded-t-[4px] bg-bp-accent transition-colors group-hover:bg-bp-accentDark"
                        style={{ height: `${barHeight(point.total)}%` }}
                      />
                    </div>
                    <span className="text-[10px] leading-none text-bp-textSecondary">
                      {shortDay(point.day)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Servicios más vendidos">
            {topServices.length === 0 ? (
              <EmptyState>Sin ventas aún.</EmptyState>
            ) : (
              <div className="flex flex-col">
                {topServices.map((service) => (
                  <div
                    key={service.name}
                    className="flex items-center gap-3 border-b border-bp-border/60 py-2.5 transition-colors last:border-b-0 hover:bg-bp-surfaceAlt/60"
                  >
                    <span className="min-w-0 flex-1 truncate text-[13px] text-bp-text">
                      {service.name}
                    </span>
                    <span className="shrink-0 text-[13px] text-bp-textSecondary">
                      × {service.times}
                    </span>
                    <span className="shrink-0 text-[13px] font-bold text-bp-text">
                      {money(service.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        {/* ---- Comparativa de barberos ---- */}
        <SectionCard title="Comparativa de barberos" className="flex min-h-0 flex-col">
          <div className="bp-stagger flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="flex items-center gap-3 border-b border-bp-border/70 px-2 pb-2.5">
              <span className="min-w-0 flex-1 text-[11px] font-bold tracking-[0.04em] text-bp-textSecondary">
                BARBERO
              </span>
              <span className="w-20 shrink-0 text-[11px] font-bold tracking-[0.04em] text-bp-textSecondary">
                CORTES
              </span>
              <span className="w-[110px] shrink-0 text-right text-[11px] font-bold tracking-[0.04em] text-bp-textSecondary">
                INGRESOS
              </span>
              <span className="w-[110px] shrink-0 text-right text-[11px] font-bold tracking-[0.04em] text-bp-textSecondary">
                COMISIÓN
              </span>
            </div>
            {ranking.map((barber, index) => (
              <div
                key={barber.barber_id}
                className={`flex h-[38px] items-center gap-3 px-2 transition-colors ${
                  index % 2 === 0 ? 'bg-white' : 'bg-bp-surfaceAlt/60'
                } hover:bg-bp-accentSoft/60`}
              >
                <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-bp-text">
                  {barber.name}
                </span>
                <span className="w-20 shrink-0 text-[13px] text-bp-text">{barber.cuts}</span>
                <span className="w-[110px] shrink-0 text-right text-[13px] text-bp-text">
                  {money(barber.revenue)}
                </span>
                <span className="w-[110px] shrink-0 text-right text-[13px] font-bold text-bp-gold">
                  {money(barber.commission)}
                </span>
              </div>
            ))}
            {ranking.length === 0 ? (
              <p className="py-3 text-[13px] text-bp-textSecondary">
                Aún no hay ventas registradas en el período.
              </p>
            ) : null}
          </div>
        </SectionCard>
      </div>
    </div>
  )
}