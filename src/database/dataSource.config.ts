import * as dotenv from 'dotenv'

if (process.env.NODE_ENV === 'production') {
  dotenv.config({ path: '.env.production' })
} else {
  dotenv.config({ path: '.env' })
  dotenv.config({ path: '.env.local', override: false })
}

import { DataSource } from 'typeorm'
import { loadDbSslCa, resolveDbSsl, assertDbSslConfig } from '../config/db-ssl'
import { User } from '../modules/users/entities'
import { Tag } from '../modules/tags/entities/tags.entities'
import { StartupProfiles } from '../modules/profiles/entities/startup-profiles.entity'
import { InvestorProfiles } from '../modules/profiles/entities/investor-profiles.entity'
import { Posts } from '../modules/posts/entities/posts.entity'
import { Reactions } from '../modules/reactions/entities/reactions.entity'
import { Follows } from '../modules/follows/entities/follows.entity'
import { UserTable1782361957998 } from './migrations/1782361957998-UserTable'
import { UpdateRoleEnum1782702393426 } from './migrations/1782702393426-UpdateRoleEnum'
import { TagsJunctionCreation1782870675851 } from './migrations/1782870675851-TagsJunctionCreation'
import { UpdateAgeColumnType1783042825596 } from './migrations/1783042825596-UpdateAgeColumnType'
import { UpdateOnboardProcessEnum1783043973663 } from './migrations/1783043973663-UpdateOnboardProcessEnum'
import { AddLocationColumn1783045969540 } from './migrations/1783045969540-AddLocationColumn'
import { RefactorOnboarding1783100000000 } from './migrations/1783100000000-RefactorOnboarding'
import { AddOnboardingStep1783200000000 } from './migrations/1783200000000-AddOnboardingStep'
import { StartupProfileSchema1786007330786 } from './migrations/1786007330786-StartupProfileSchema'
import { InvestorProfilesSchema1786020573120 } from './migrations/1786020573120-InvestorProfilesSchema'
import { PostsSchema1786071519998 } from './migrations/1786071519998-PostsSchema'
import { ReactionsSchema1786094100789 } from './migrations/1786094100789-ReactionsSchema'
import { AddUserAvatarUrl1786100000000 } from './migrations/1786100000000-AddUserAvatarUrl'
import { FollowsSchema1786110000000 } from './migrations/1786110000000-FollowsSchema'
import { AddUserUrlKey1786120000000 } from './migrations/1786120000000-AddUserUrlKey'
import { TagKindsAndCatalog1786130000000 } from './migrations/1786130000000-TagKindsAndCatalog'
import { AddUserDateOfBirth1786140000000 } from './migrations/1786140000000-AddUserDateOfBirth'
import { AddReactionCreatedAt1786150000000 } from './migrations/1786150000000-AddReactionCreatedAt'
import { PostAuthorship1786160000000 } from './migrations/1786160000000-PostAuthorship'
import { ReactionReactor1786170000000 } from './migrations/1786170000000-ReactionReactor'

const dbHost = process.env.DB_HOST || '127.0.0.1'
const dbUsername = process.env.DB_USERNAME || 'postgres'
const dbSsl = resolveDbSsl({
  host: dbHost,
  sslMode: process.env.PGSSLMODE,
  ca: loadDbSslCa({
    pem: process.env.DB_SSL_CA,
    certPath: process.env.PGSSLROOTCERT,
  }),
})
assertDbSslConfig(dbSsl, process.env.PGSSLMODE)

if (process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true') {
  // Keep CI diagnostics non-sensitive.
  console.info('[db] TypeORM data source', {
    port: process.env.DB_PORT || '54322',
    ssl: Boolean(dbSsl),
    verify: typeof dbSsl === 'object' && dbSsl.rejectUnauthorized === true,
    hasCa:
      typeof dbSsl === 'object' &&
      dbSsl.rejectUnauthorized === true &&
      Boolean(dbSsl.ca),
  })
}

export default new DataSource({
  type: 'postgres',
  host: dbHost,
  port: parseInt(process.env.DB_PORT || '54322', 10),
  username: dbUsername,
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'postgres',
  ssl: dbSsl,
  extra: { ssl: dbSsl },
  synchronize: false,
  entities: [
    User,
    Tag,
    StartupProfiles,
    InvestorProfiles,
    Posts,
    Reactions,
    Follows,
  ],
  migrations: [
    UserTable1782361957998,
    UpdateRoleEnum1782702393426,
    TagsJunctionCreation1782870675851,
    UpdateAgeColumnType1783042825596,
    UpdateOnboardProcessEnum1783043973663,
    AddLocationColumn1783045969540,
    RefactorOnboarding1783100000000,
    AddOnboardingStep1783200000000,
    StartupProfileSchema1786007330786,
    InvestorProfilesSchema1786020573120,
    PostsSchema1786071519998,
    ReactionsSchema1786094100789,
    AddUserAvatarUrl1786100000000,
    FollowsSchema1786110000000,
    AddUserUrlKey1786120000000,
    TagKindsAndCatalog1786130000000,
    AddUserDateOfBirth1786140000000,
    AddReactionCreatedAt1786150000000,
    PostAuthorship1786160000000,
    ReactionReactor1786170000000,
  ],
})
