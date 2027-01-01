import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { CustomWeightsPopover } from '@/components/custom-weights-popover'
import { Tooltip } from '@/components/tooltip'
import { PeakHoursControls } from '@/components/peak-hours-controls'
import { KeyConcurrencyOverrides } from '@/components/key-concurrency-overrides'
import { ReliabilityFloorControl } from '@/components/reliability-floor-control'
import { ProviderMomentControl } from '@/components/provider-moment-control'
import { DecisionRoutingPopover, DecisionSetupGuide } from '@/components/decision-routing-popover'
import { apiFetch } from '@/lib/api'
import {
  keyCapChoices,
  type FallbackEntry,
  type RoutingData,
  type RoutingStrategy,
  type RoutingWeights,
  type KeySelectionStrategy,
} from '@/lib/routing'
import { useI18n } from '@/i18n'

// The routing-strategy card ("Estratégia de roteamento"), moved out of the
// HoreLLM page into the HoreRoute tab (Fatia 8). It owns its query + mutation
// (same query key as before, so the cache is shared) so HoreRoute can render it
// standalone.
export const STRATEGIES: { key: RoutingStrategy; tKey: string }[] = [
  { key: 'priority', tKey: 'manual' },
  { key: 'balanced', tKey: 'balanced' },
  { key: 'smartest', tKey: 'smartest' },
  { key: 'fastest', tKey: 'fastest' },
  { key: 'reliable', tKey: 'reliable' },
  { key: 'custom', tKey: 'custom' },
  { key: 'decision', tKey: 'decision' },
]

const OPTIONS_COLLAPSED_KEY = 'freellmapi.routingMoreOptions.collapsed'

function readOptionsCollapsed(): boolean {
  try {
    const stored = localStorage.getItem(OPTIONS_COLLAPSED_KEY)
    return stored === null ? true : stored === '1'
  } catch {
    return true
  }
}

export function RoutingStrategyCard() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [optionsCollapsed, setOptionsCollapsed] = useState(readOptionsCollapsed)

  const { data: routing } = useQuery<RoutingData>({
    queryKey: ['fallback', 'routing'],
    queryFn: () => apiFetch('/api/fallback/routing'),
    refetchInterval: 15_000,
  })

  // Providers with at least one key — the set worth offering a per-provider
  // concurrency cap for (#2401).
  const { data: entries = [] } = useQuery<FallbackEntry[]>({
    queryKey: ['fallback', 'entries'],
    queryFn: () => apiFetch('/api/fallback'),
  })
  const configuredPlatforms = Array.isArray(entries) ? [...new Set(entries.filter(e => e.keyCount > 0).map(e => e.platform))] : []

  const strategyMutation = useMutation({
    mutationFn: (payload: {
      strategy: RoutingStrategy; weights?: RoutingWeights; exploreEnabled?: boolean
      peakHoursAdjust?: boolean; peakStartHour?: number; peakEndHour?: number; peakTimezone?: string
      keySelectionStrategy?: KeySelectionStrategy; cooldownCeilingMs?: number | null
      maxConcurrencyPerKey?: number | null
      maxConcurrencyPerKeyOverrides?: Record<string, number | null>
      decisionModel?: string; decisionMinProbability?: number
    }) =>
      apiFetch('/api/fallback/routing', { method: 'PUT', body: JSON.stringify(payload) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fallback', 'routing'] }),
  })

  const strategy: RoutingStrategy = routing?.strategy ?? 'balanced'
  // PUT /fallback/routing needs the strategy with every option change. Until
  // the routing query has answered, the only value at hand is the 'balanced'
  // placeholder above, and sending it would reset the real strategy (#2384).
  const routingLoaded = routing !== undefined
  const saveOption = (option: Omit<Parameters<typeof strategyMutation.mutate>[0], 'strategy'>) => {
    if (!routing) return
    strategyMutation.mutate({ strategy: routing.strategy, ...option })
  }
  const keySelection: KeySelectionStrategy = routing?.keySelectionStrategy ?? 'auto'
  const isManual = strategy === 'priority'
  const toggleOptions = () => {
    setOptionsCollapsed(prev => {
      const next = !prev
      try { localStorage.setItem(OPTIONS_COLLAPSED_KEY, next ? '1' : '0') } catch { /* private mode */ }
      return next
    })
  }

  return (
    <section className="rounded-3xl border bg-card p-5">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-sm font-medium">{t('strategies.title')}</h2>
        {routing?.weights && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {t('strategies.weightsSummary', {
              reliability: Math.round(routing.weights.reliability * 100),
              speed: Math.round(routing.weights.speed * 100),
              intelligence: Math.round(routing.weights.intelligence * 100),
            })}
            {/* These numbers are not the preset's while the peak-hours
                adjustment is firing, so say so right where they are read. */}
            {routing.peakAdjusted && (
              <Tooltip text={t('strategies.peakActiveHint')}>
                <span className="ml-1 cursor-help underline decoration-dotted underline-offset-2">
                  {t('strategies.peakActive')}
                </span>
              </Tooltip>
            )}
          </span>
        )}
      </div>

      {/* Pills left, the quiet "More options" disclosure right. Everything
          secondary hangs off that toggle so the card reads as one choice. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border p-1">
          {STRATEGIES.map(s => {
            const pillClass = `px-3 py-1.5 text-xs rounded-lg transition-colors ${
              s.key === strategy
                ? 'bg-foreground text-background font-medium'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`
            // Decision with nothing able to decide (#1354): the pill opens a
            // setup guide instead of switching to a strategy that would
            // route everything as Balanced.
            const needsSetup = s.key === 'decision' && strategy !== 'decision' && routing?.decision && !routing.decision.ready
            // The guide explains itself, so it skips the hover blurb, which
            // would otherwise sit on top of the guide's buttons.
            if (needsSetup && routing?.decision) {
              return (
                <DecisionSetupGuide key={s.key} status={routing.decision} className={pillClass}>
                  {t(`strategies.${s.tKey}`)}
                </DecisionSetupGuide>
              )
            }
            return (
              <Tooltip key={s.key} text={t(`strategies.${s.tKey}Blurb`)}>
                <button
                  disabled={strategyMutation.isPending}
                  onClick={() => strategyMutation.mutate({ strategy: s.key })}
                  className={pillClass}
                >
                  {t(`strategies.${s.tKey}`)}
                </button>
              </Tooltip>
            )
          })}
          {strategy === 'custom' && routing && (
            <CustomWeightsPopover
              saved={routing.customWeights}
              saving={strategyMutation.isPending}
              onSave={w => strategyMutation.mutate({ strategy: 'custom', weights: w })}
            />
          )}
          {strategy === 'decision' && routing?.decision && (
            <DecisionRoutingPopover
              status={routing.decision}
              saving={strategyMutation.isPending}
              onSave={settings => strategyMutation.mutate({ strategy: 'decision', ...settings })}
            />
          )}
        </div>

        <button
          type="button"
          onClick={toggleOptions}
          aria-expanded={!optionsCollapsed}
          className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {t('strategies.moreOptions')}
          <ChevronDown className={`size-3.5 transition-transform ${optionsCollapsed ? '-rotate-90' : ''}`} />
        </button>
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        {isManual ? t('strategies.modeManualHint') : t('strategies.modeScoreHint')}
      </p>

      {!optionsCollapsed && (
        <div className="mt-3 flex flex-col items-start gap-2 border-t pt-3">
          {/* Key selection (#919). A separate knob from the strategy above:
              that one ranks MODELS, this one picks between several keys of
              the same provider. Shown in every mode — manual chain order
              still leaves the choice of key open. */}
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t('strategies.keySelection')}</span>
            <select
              value={keySelection}
              disabled={strategyMutation.isPending || !routingLoaded}
              onChange={e => saveOption({ keySelectionStrategy: e.target.value as KeySelectionStrategy })}
              className="rounded-lg border bg-background px-2 py-1.5 text-xs text-foreground"
            >
              <option value="auto">{t('strategies.keySelectionAuto')}</option>
              <option value="least-remaining">{t('strategies.keySelectionLeastRemaining')}</option>
              <option value="round-robin">{t('strategies.keySelectionRoundRobin')}</option>
            </select>
            <Tooltip text={t('strategies.keySelectionHint')}>
              <span className="cursor-help underline decoration-dotted underline-offset-2">?</span>
            </Tooltip>
          </label>

          {/* Cooldown ceiling (#952). Caps the router's OWN rate-limit
              bench guesses (the escalation ladder); provider-stated retry
              times and the 402/403 day benches are never shortened
              (#2400). Shown in every mode: the ladder runs regardless of
              how models are ranked. */}
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t('strategies.cooldownCeiling')}</span>
            <select
              value={routing?.cooldownCeilingMs == null ? '' : String(routing.cooldownCeilingMs)}
              disabled={strategyMutation.isPending || !routingLoaded}
              onChange={e => saveOption({ cooldownCeilingMs: e.target.value === '' ? null : Number(e.target.value) })}
              className="rounded-lg border bg-background px-2 py-1.5 text-xs text-foreground"
            >
              <option value="">{t('strategies.cooldownCeilingDefault')}</option>
              <option value={String(10 * 60_000)}>{t('strategies.cooldownCeiling10m')}</option>
              <option value={String(60 * 60_000)}>{t('strategies.cooldownCeiling1h')}</option>
              <option value={String(6 * 60 * 60_000)}>{t('strategies.cooldownCeiling6h')}</option>
            </select>
            <Tooltip text={t('strategies.cooldownCeilingHint')}>
              <span className="cursor-help underline decoration-dotted underline-offset-2">?</span>
            </Tooltip>
          </label>

          {/* Max concurrency per key (#2401): requests over the cap queue for a
              slot instead of 429-ing. Shown in every mode: the queue runs
              regardless of how models are ranked. 'Default' stores nothing, so the
              environment variables still decide; 0 is an explicit unlimited. */}
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t('strategies.maxConcurrencyPerKey')}</span>
            <select
              value={routing?.maxConcurrencyPerKey == null ? '' : String(routing.maxConcurrencyPerKey)}
              disabled={strategyMutation.isPending || !routingLoaded}
              onChange={e => saveOption({ maxConcurrencyPerKey: e.target.value === '' ? null : Number(e.target.value) })}
              className="rounded-lg border bg-background px-2 py-1.5 text-xs text-foreground"
            >
              <option value="">{t('strategies.maxConcurrencyPerKeyDefault')}</option>
              <option value="0">{t('strategies.maxConcurrencyPerKeyUnlimited')}</option>
              {keyCapChoices(routing?.maxConcurrencyPerKey).map(cap => (
                <option key={cap} value={String(cap)}>{cap}</option>
              ))}
            </select>
            <Tooltip text={t('strategies.maxConcurrencyPerKeyHint')}>
              <span className="cursor-help underline decoration-dotted underline-offset-2">?</span>
            </Tooltip>
          </label>
          {/* The same cap per provider, for the common case where one relay meters
              concurrency per account and the rest of the pool does not. */}
          <KeyConcurrencyOverrides
            routing={routing}
            platforms={configuredPlatforms}
            saving={strategyMutation.isPending ? strategyMutation.variables?.maxConcurrencyPerKeyOverrides : undefined}
            disabled={strategyMutation.isPending || !routingLoaded}
            onSave={overrides => saveOption({ maxConcurrencyPerKeyOverrides: overrides })}
          />

          {/* Exploration toggle (#685 follow-up): a niche knob that gives
              unmeasured models a guaranteed chance to be tried so they build
              reliability/speed data. Hidden in Manual mode, where
              routeRequest ignores it. */}
          {!isManual && (
            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={routing?.exploreEnabled ?? false}
                disabled={strategyMutation.isPending || !routingLoaded}
                onChange={e => saveOption({ exploreEnabled: e.target.checked })}
                className="size-3.5 accent-foreground"
              />
              <span>{t('strategies.explore')}</span>
              <Tooltip text={t('strategies.exploreHint')}>
                <span className="cursor-help underline decoration-dotted underline-offset-2">?</span>
              </Tooltip>
            </label>
          )}

          {/* Peak-hours adjustment (#760): an opt-in tweak to the preset
              weights, and off it does nothing at all. Its "(peak hours)"
              marker on the weight summary above stays visible either way —
              that one explains live behaviour. */}
          {!isManual && routing && (
            <PeakHoursControls
              routing={routing}
              strategy={strategy}
              saving={strategyMutation.isPending}
              onSave={p => saveOption(p)}
            />
          )}

          {/* Minimum reliability floor (#filter): independent of the strategy
              snapshot — lives in settings, so it owns its own query/mutation.
              Shown in every mode; the floor pre-filters the candidate chain
              regardless of how models are ranked. */}
          <ReliabilityFloorControl />
          {/* Provider-moment failure attribution (#1347, opt-in): 429s, 5xx,
              timeouts and transport drops steer the key without counting
              against the model's reliability. Off by default. */}
          <ProviderMomentControl />
        </div>
      )}

    </section>
  )
}
