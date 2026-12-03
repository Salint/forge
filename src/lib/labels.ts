const LABEL_PALETTES = [
  'border-indigo-500/30 bg-indigo-500/12 text-indigo-300',
  'border-emerald-500/30 bg-emerald-500/12 text-emerald-300',
  'border-sky-500/30 bg-sky-500/12 text-sky-300',
  'border-violet-500/30 bg-violet-500/12 text-violet-300',
  'border-amber-500/30 bg-amber-500/12 text-amber-300',
  'border-pink-500/30 bg-pink-500/12 text-pink-300',
  'border-teal-500/30 bg-teal-500/12 text-teal-300',
] as const

export function getLabelBadgeClass(label: string): string {
  const normalized = label.trim().toLowerCase()
  let hash = 0
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0
  }
  return LABEL_PALETTES[hash % LABEL_PALETTES.length]
}
