import type { User } from '../users/entities'
import { userProfilePath } from '../users/utils/url-key'
import type { InvestorProfiles } from './entities/investor-profiles.entity'
import type { StartupProfiles } from './entities/startup-profiles.entity'
import { STAGE_LABELS, type StageType } from './profiles.type'

export type AccountType = 'user' | 'startup' | 'investor'

export type AccountSummary = {
  id: string
  name: string
  headline: string | null
  location: string | null
  avatarUrl: string | null
  /** Ready-to-use app path (e.g. `/u/dao-nguyen`). */
  href: string
  urlKey?: string
  views?: number
  connections?: number
  accountType: AccountType
}

export type StartupProfileResponse = {
  id: string
  userId: string
  companyName: string
  description: string | null
  stage: StartupProfiles['stage']
  industry: string
  websiteUrl: string | null
  /** Present on owner create/update; omitted from public GETs. */
  contactEmail?: string
  avatarUrl: string | null
  logoUrl: string | null
  foundedAt: string
  views: number
  connections: number
  followersCount: number
  href: string
}

export type InvestorProfileResponse = {
  id: string
  userId: string
  firmName: string
  description: string | null
  industry: string
  /** Present on owner create/update; omitted from public GETs. */
  contactEmail?: string
  avatarUrl: string | null
  logoUrl: string | null
  websiteUrl: string | null
  minInvestmentUsd: number | null
  maxInvestmentUsd: number | null
  views: number
  connections: number
  followersCount: number
  href: string
}

export type PublicUserProfileResponse = {
  id: string
  /** Persisted `users.url_key`. Always set for onboarded users. */
  urlKey: string
  /** Ready-to-use app path (`/u/:urlKey`). */
  profilePath: string
  name: string | null
  role: User['role']
  /** Display label (catalog / tag name). */
  occupation: string | null
  /** Stable tag key for i18n / filters. */
  occupationKey: string | null
  /** Display label (city name or fixed seed). */
  location: string | null
  /** Stable tag key for i18n / filters. */
  locationKey: string | null
  avatarUrl: string | null
  /** Goal tag keys — clients translate via onboard.heading.goal_*. */
  goals: string[]
  followersCount: number
  followingCount: number
}

export function toStartupResponse(
  profile: StartupProfiles,
  options: { includeContactEmail?: boolean } = {},
): StartupProfileResponse {
  const founded =
    profile.founded_at instanceof Date
      ? profile.founded_at.toISOString().slice(0, 10)
      : String(profile.founded_at).slice(0, 10)

  const includeContactEmail = options.includeContactEmail ?? true
  return {
    id: profile.id,
    userId: profile.user_id,
    companyName: profile.company_name,
    description: profile.description ?? null,
    stage: profile.stage,
    industry: profile.industry,
    websiteUrl: profile.website_url ?? null,
    ...(includeContactEmail ? { contactEmail: profile.contact_email } : {}),
    avatarUrl: profile.avatar_url ?? null,
    logoUrl: profile.logo_url ?? null,
    foundedAt: founded,
    views: profile.views,
    connections: profile.connections,
    followersCount: profile.connections,
    href: `/startup/${profile.id}`,
  }
}

export function toInvestorResponse(
  profile: InvestorProfiles,
  options: { includeContactEmail?: boolean } = {},
): InvestorProfileResponse {
  const includeContactEmail = options.includeContactEmail ?? true
  return {
    id: profile.id,
    userId: profile.user_id,
    firmName: profile.firm_name,
    description: profile.description ?? null,
    industry: profile.industry,
    ...(includeContactEmail ? { contactEmail: profile.contact_email } : {}),
    avatarUrl: profile.avatar_url ?? null,
    logoUrl: profile.logo_url ?? null,
    websiteUrl: profile.website_url ?? null,
    minInvestmentUsd:
      profile.min_investment_usd == null
        ? null
        : Number(profile.min_investment_usd),
    maxInvestmentUsd:
      profile.max_investment_usd == null
        ? null
        : Number(profile.max_investment_usd),
    views: profile.views,
    connections: profile.connections,
    followersCount: profile.connections,
    href: `/investor/${profile.id}`,
  }
}

export function toPublicUserProfile(user: User): PublicUserProfileResponse {
  if (!user.url_key) {
    throw new Error(`Onboarded user ${user.supabaseUid} is missing url_key`)
  }

  return {
    id: user.supabaseUid,
    urlKey: user.url_key,
    profilePath: userProfilePath(user.url_key),
    name: user.name ?? null,
    role: user.role,
    occupation: user.occupation ?? null,
    occupationKey: user.occupation ?? null,
    location: user.location ?? null,
    locationKey: user.location ?? null,
    avatarUrl: user.avatar_url ?? null,
    goals: user.tags?.map((tag) => tag.key) ?? [],
    followersCount: 0,
    followingCount: 0,
  }
}

export function personalAccountSummary(user: User): AccountSummary {
  if (!user.url_key) {
    throw new Error(`Onboarded user ${user.supabaseUid} is missing url_key`)
  }

  const roleLabel = user.role ? `${user.role} / Personal Account` : 'Personal'
  return {
    id: user.supabaseUid,
    urlKey: user.url_key,
    href: userProfilePath(user.url_key),
    name: user.name?.trim() || 'Member',
    headline: roleLabel,
    location: user.location ?? null,
    avatarUrl: user.avatar_url ?? null,
    accountType: 'user',
  }
}

export function startupHeadline(
  industryLabel: string,
  stage: StageType,
): string {
  return `${industryLabel} / ${STAGE_LABELS[stage] ?? stage}`
}

export function startupAccountSummary(
  profile: StartupProfiles,
): AccountSummary {
  return {
    id: profile.id,
    name: profile.company_name,
    headline: startupHeadline(profile.industry, profile.stage),
    location: null,
    avatarUrl: profile.avatar_url ?? profile.logo_url ?? null,
    href: `/startup/${profile.id}`,
    views: profile.views,
    connections: profile.connections,
    accountType: 'startup',
  }
}

export function investorAccountSummary(
  profile: InvestorProfiles,
): AccountSummary {
  return {
    id: profile.id,
    name: profile.firm_name,
    headline: profile.industry,
    location: null,
    avatarUrl: profile.avatar_url ?? profile.logo_url ?? null,
    href: `/investor/${profile.id}`,
    views: profile.views,
    connections: profile.connections,
    accountType: 'investor',
  }
}
