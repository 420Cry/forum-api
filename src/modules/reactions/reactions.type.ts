export const reactionList = [
  'back',
  'watch',
  'signal',
  'celebrate',
  'insight',
] as const
export const reactableContent = ['post', 'comment'] as const
export const reactorTypes = ['user', 'startup', 'investor'] as const

export type ReactionType = (typeof reactionList)[number]
export type ReactableType = (typeof reactableContent)[number]
export type ReactorType = (typeof reactorTypes)[number]
