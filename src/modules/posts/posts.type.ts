export const postVisibility = ['public', 'private'] as const
export type VisibilityType = (typeof postVisibility)[number]

export const postAuthorTypes = ['startup', 'investor'] as const
export type PostAuthorType = (typeof postAuthorTypes)[number]
