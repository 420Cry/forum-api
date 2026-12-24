export const startupProfilesStage = [
  'pre_seed',
  'seed',
  'series_a',
  'growth',
  'scale',
  'exit',
] as const

export type StageType = (typeof startupProfilesStage)[number]

export const STAGE_LABELS: Record<StageType, string> = {
  pre_seed: 'Pre-seed',
  seed: 'Seed',
  series_a: 'Series A',
  growth: 'Growth',
  scale: 'Scale',
  exit: 'Exit',
}

export const ORG_NAME_MAX_LENGTH = 100
export const ORG_DESCRIPTION_MAX_LENGTH = 2000
