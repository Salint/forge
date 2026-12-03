import type { TicketImportance } from '../types/workspace'

export interface ImportanceMeta {
  value: TicketImportance
  label: string
  dotClass: string
  badgeClass: string
  activeButtonClass: string
}

export const IMPORTANCE_META: Record<TicketImportance, ImportanceMeta> = {
  none: {
    value: 'none',
    label: 'None',
    dotClass: 'bg-zinc-500',
    badgeClass: 'border-zinc-700/80 bg-zinc-800/60 text-zinc-400',
    activeButtonClass: 'border-zinc-600 bg-zinc-800 text-zinc-100',
  },
  low: {
    value: 'low',
    label: 'Low',
    dotClass: 'bg-sky-400',
    badgeClass: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
    activeButtonClass: 'border-sky-500/50 bg-sky-500/15 text-sky-200',
  },
  medium: {
    value: 'medium',
    label: 'Medium',
    dotClass: 'bg-amber-400',
    badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    activeButtonClass: 'border-amber-500/50 bg-amber-500/15 text-amber-200',
  },
  high: {
    value: 'high',
    label: 'High',
    dotClass: 'bg-orange-400',
    badgeClass: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
    activeButtonClass: 'border-orange-500/50 bg-orange-500/15 text-orange-200',
  },
  urgent: {
    value: 'urgent',
    label: 'Urgent',
    dotClass: 'bg-rose-400',
    badgeClass: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
    activeButtonClass: 'border-rose-500/60 bg-rose-500/20 text-rose-200',
  },
}
