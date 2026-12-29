import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { In } from 'typeorm'
import { TagsService } from '../tags/tags.service'
import { UsersService } from '../users/users.service'
import { LocationsService } from '../locations/locations.service'
import { OccupationsService } from '../occupations/occupations.service'
import { Follows } from '../follows/entities/follows.entity'
import { InvestorProfiles } from './entities/investor-profiles.entity'
import { StartupProfiles } from './entities/startup-profiles.entity'
import { ProfilesService } from './profiles.service'

const UID = '11111111-1111-1111-1111-111111111111'

describe('ProfilesService', () => {
  let service: ProfilesService
  let startupRepo: {
    findOne: jest.Mock
    find: jest.Mock
    create: jest.Mock
    save: jest.Mock
  }
  let investorRepo: {
    findOne: jest.Mock
    find: jest.Mock
    create: jest.Mock
    save: jest.Mock
  }
  let usersService: {
    findBySupabaseUid: jest.Mock
    findBySupabaseUidWithTags: jest.Mock
    findOnboardedByUrlKeyOrId: jest.Mock
    ensureUrlKey: jest.Mock
    createOnboardedQuery: jest.Mock
  }
  let tagsService: {
    labelMap: jest.Mock
    findOneByKeyAndKind: jest.Mock
  }
  let followsRepo: {
    count: jest.Mock
  }

  beforeEach(async () => {
    followsRepo = {
      count: jest.fn().mockResolvedValue(0),
    }
    startupRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((row: Record<string, unknown>) => row),
      save: jest.fn((row: Record<string, unknown>) =>
        Promise.resolve({
          id: '22222222-2222-2222-2222-222222222222',
          views: 0,
          connections: 0,
          ...row,
        }),
      ),
    }
    investorRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((row: Record<string, unknown>) => row),
      save: jest.fn((row: Record<string, unknown>) =>
        Promise.resolve({
          id: '33333333-3333-3333-3333-333333333333',
          views: 0,
          connections: 0,
          ...row,
        }),
      ),
    }
    usersService = {
      findBySupabaseUid: jest.fn(),
      findBySupabaseUidWithTags: jest.fn(),
      findOnboardedByUrlKeyOrId: jest.fn(),
      ensureUrlKey: jest.fn((user: Record<string, unknown>) =>
        Promise.resolve({
          ...user,
          url_key: user.url_key ?? 'alex-morgan',
        }),
      ),
      createOnboardedQuery: jest.fn(),
    }
    tagsService = {
      labelMap: jest.fn((keys: Array<string | null | undefined>) => {
        const map = new Map<string, string>()
        for (const key of keys) {
          if (key) map.set(key, key === 'climate' ? 'Climate' : key)
        }
        return Promise.resolve(map)
      }),
      findOneByKeyAndKind: jest.fn((key: string, kind: string) =>
        Promise.resolve(
          key === 'climate' && kind === 'industry'
            ? { id: 1, key, name: 'Climate', kind }
            : null,
        ),
      ),
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProfilesService,
        { provide: getRepositoryToken(StartupProfiles), useValue: startupRepo },
        {
          provide: getRepositoryToken(InvestorProfiles),
          useValue: investorRepo,
        },
        { provide: getRepositoryToken(Follows), useValue: followsRepo },
        { provide: UsersService, useValue: usersService },
        { provide: TagsService, useValue: tagsService },
        {
          provide: LocationsService,
          useValue: { nameForKey: jest.fn(() => undefined) },
        },
        {
          provide: OccupationsService,
          useValue: { nameForKey: jest.fn(() => undefined) },
        },
      ],
    }).compile()

    service = module.get(ProfilesService)
  })

  describe('createStartup', () => {
    it('creates a startup profile for an onboarded user', async () => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: new Date(),
        role: 'Founder',
      })
      startupRepo.findOne.mockResolvedValue(null)

      const result = await service.createStartup(UID, {
        companyName: 'HelloWorld',
        stage: 'pre_seed',
        industry: 'climate',
        contactEmail: 'hello@example.com',
        foundedAt: '2024-01-15',
      })

      expect(result.companyName).toBe('HelloWorld')
      expect(startupRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ industry: 'climate' }),
      )
    })

    it('rejects an unknown industry', async () => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: new Date(),
        role: 'Founder',
      })
      startupRepo.findOne.mockResolvedValue(null)

      await expect(
        service.createStartup(UID, {
          companyName: 'HelloWorld',
          stage: 'pre_seed',
          industry: 'made_up',
          contactEmail: 'hello@example.com',
          foundedAt: '2024-01-15',
        }),
      ).rejects.toThrow('Unknown industry: made_up')
      expect(startupRepo.save).not.toHaveBeenCalled()
    })

    it('rejects when startup already exists', async () => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: new Date(),
        role: 'Founder',
      })
      startupRepo.findOne.mockResolvedValue({ id: 'existing' })

      await expect(
        service.createStartup(UID, {
          companyName: 'HelloWorld',
          stage: 'pre_seed',
          industry: 'climate',
          contactEmail: 'hello@example.com',
          foundedAt: '2024-01-15',
        }),
      ).rejects.toThrow(ConflictException)
    })

    it('rejects when user is not onboarded', async () => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: null,
      })

      await expect(
        service.createStartup(UID, {
          companyName: 'HelloWorld',
          stage: 'pre_seed',
          industry: 'climate',
          contactEmail: 'hello@example.com',
          foundedAt: '2024-01-15',
        }),
      ).rejects.toThrow(BadRequestException)
    })

    it('rejects an investor creating a startup', async () => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: new Date(),
        role: 'Investor',
      })

      await expect(
        service.createStartup(UID, {
          companyName: 'HelloWorld',
          stage: 'pre_seed',
          industry: 'climate',
          contactEmail: 'hello@example.com',
          foundedAt: '2024-01-15',
        }),
      ).rejects.toThrow(ForbiddenException)
      expect(startupRepo.save).not.toHaveBeenCalled()
    })
  })

  describe('updateStartup', () => {
    beforeEach(() => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: new Date(),
        role: 'Founder',
      })
      startupRepo.findOne.mockResolvedValue({
        id: '22222222-2222-2222-2222-222222222222',
        user_id: UID,
        company_name: 'HelloWorld',
        stage: 'pre_seed',
        industry: 'fintech',
        contact_email: 'hello@example.com',
        founded_at: new Date('2024-01-15'),
        views: 0,
        connections: 0,
      })
    })

    it('saves a known industry by key', async () => {
      await service.updateStartup(UID, { industry: 'climate' })

      expect(startupRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ industry: 'climate' }),
      )
    })

    it('rejects an unknown industry', async () => {
      await expect(
        service.updateStartup(UID, { industry: 'made_up' }),
      ).rejects.toThrow('Unknown industry: made_up')
      expect(startupRepo.save).not.toHaveBeenCalled()
    })

    it('skips the industry check when none is sent', async () => {
      await service.updateStartup(UID, { companyName: 'NewName' })

      expect(tagsService.findOneByKeyAndKind).not.toHaveBeenCalled()
      expect(startupRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ industry: 'fintech' }),
      )
    })
  })

  describe('listAccounts', () => {
    it('returns personal + org accounts', async () => {
      usersService.findBySupabaseUidWithTags.mockResolvedValue({
        supabaseUid: UID,
        email: 'founder@example.com',
        name: 'Alex Morgan',
        role: 'Founder',
        location: 'Austin',
        avatar_url: null,
        url_key: 'alex-morgan',
        onboarded_at: new Date(),
        tags: [],
      })
      startupRepo.findOne.mockResolvedValue({
        id: '22222222-2222-2222-2222-222222222222',
        company_name: 'HelloWorld',
        industry: 'Climate',
        stage: 'pre_seed',
        avatar_url: null,
        logo_url: null,
        views: 10,
        connections: 2,
      })
      investorRepo.findOne.mockResolvedValue(null)

      const accounts = await service.listAccounts(UID)
      expect(accounts).toHaveLength(2)
      expect(accounts[0]?.accountType).toBe('user')
      expect(accounts[0]?.href).toBe('/u/alex-morgan')
      expect(accounts[1]?.accountType).toBe('startup')
      expect(accounts[1]?.href).toBe(
        '/startup/22222222-2222-2222-2222-222222222222',
      )
    })
  })

  describe('getStartup', () => {
    it('returns the profile without writing views', async () => {
      startupRepo.findOne.mockResolvedValue({
        id: '22222222-2222-2222-2222-222222222222',
        user_id: UID,
        company_name: 'HelloWorld',
        description: null,
        stage: 'pre_seed',
        industry: 'Climate',
        website_url: null,
        contact_email: 'hello@example.com',
        avatar_url: null,
        logo_url: null,
        founded_at: new Date('2024-01-15'),
        views: 3,
        connections: 0,
      })

      const result = await service.getStartup(
        '22222222-2222-2222-2222-222222222222',
      )
      expect(result.views).toBe(3)
      expect(startupRepo.save).not.toHaveBeenCalled()
      expect(result).not.toHaveProperty('contactEmail')
    })

    it('throws when missing', async () => {
      startupRepo.findOne.mockResolvedValue(null)
      await expect(
        service.getStartup('22222222-2222-2222-2222-222222222222'),
      ).rejects.toThrow(NotFoundException)
    })
  })

  describe('recordStartupView', () => {
    it('increments views for an authenticated ping', async () => {
      startupRepo.findOne.mockResolvedValue({
        id: '22222222-2222-2222-2222-222222222222',
        views: 3,
      })
      startupRepo.save.mockImplementation((row: Record<string, unknown>) =>
        Promise.resolve(row),
      )

      const result = await service.recordStartupView(
        '22222222-2222-2222-2222-222222222222',
      )
      expect(result.views).toBe(4)
    })
  })

  describe('createInvestor', () => {
    it('creates an investor profile', async () => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: new Date(),
        role: 'Investor',
      })
      investorRepo.findOne.mockResolvedValue(null)

      const result = await service.createInvestor(UID, {
        firmName: 'North Bench',
        industry: 'climate',
        contactEmail: 'partners@example.com',
        minInvestmentUsd: 50_000,
        maxInvestmentUsd: 200_000,
      })

      expect(result.firmName).toBe('North Bench')
      expect(result.minInvestmentUsd).toBe(50_000)
      expect(investorRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ industry: 'climate' }),
      )
    })

    it('rejects an unknown industry', async () => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: new Date(),
        role: 'Investor',
      })
      investorRepo.findOne.mockResolvedValue(null)

      await expect(
        service.createInvestor(UID, {
          firmName: 'North Bench',
          industry: 'made_up',
          contactEmail: 'partners@example.com',
        }),
      ).rejects.toThrow('Unknown industry: made_up')
      expect(investorRepo.save).not.toHaveBeenCalled()
    })

    it('rejects a founder creating an investor profile', async () => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: new Date(),
        role: 'Founder',
      })

      await expect(
        service.createInvestor(UID, {
          firmName: 'North Bench',
          industry: 'climate',
          contactEmail: 'partners@example.com',
        }),
      ).rejects.toThrow(ForbiddenException)
      expect(investorRepo.save).not.toHaveBeenCalled()
    })

    it('rejects a maximum below the minimum', async () => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: new Date(),
        role: 'Investor',
      })
      investorRepo.findOne.mockResolvedValue(null)

      await expect(
        service.createInvestor(UID, {
          firmName: 'North Bench',
          industry: 'climate',
          contactEmail: 'partners@example.com',
          minInvestmentUsd: 200_000,
          maxInvestmentUsd: 50_000,
        }),
      ).rejects.toThrow(BadRequestException)
      expect(investorRepo.save).not.toHaveBeenCalled()
    })
  })

  describe('updateInvestor', () => {
    beforeEach(() => {
      usersService.findBySupabaseUid.mockResolvedValue({
        supabaseUid: UID,
        onboarded_at: new Date(),
        role: 'Investor',
      })
      investorRepo.findOne.mockResolvedValue({
        id: '33333333-3333-3333-3333-333333333333',
        user_id: UID,
        firm_name: 'North Bench',
        industry: 'climate',
        contact_email: 'partners@example.com',
        min_investment_usd: '50000',
        max_investment_usd: '200000',
        views: 0,
        connections: 0,
      })
    })

    it('rejects a new maximum below the stored minimum', async () => {
      await expect(
        service.updateInvestor(UID, { maxInvestmentUsd: 10_000 }),
      ).rejects.toThrow(BadRequestException)
      expect(investorRepo.save).not.toHaveBeenCalled()
    })

    it('saves a new maximum above the stored minimum', async () => {
      const result = await service.updateInvestor(UID, {
        maxInvestmentUsd: 300_000,
      })

      expect(result.maxInvestmentUsd).toBe(300_000)
      expect(tagsService.findOneByKeyAndKind).not.toHaveBeenCalled()
    })

    it('rejects an unknown industry', async () => {
      await expect(
        service.updateInvestor(UID, { industry: 'made_up' }),
      ).rejects.toThrow('Unknown industry: made_up')
      expect(investorRepo.save).not.toHaveBeenCalled()
    })
  })

  describe('assertOwnsOrg', () => {
    const ORG = '44444444-4444-4444-4444-444444444444'

    it('passes when the user owns the startup', async () => {
      startupRepo.findOne.mockResolvedValue({ id: ORG, user_id: UID })

      await expect(
        service.assertOwnsOrg(UID, { type: 'startup', id: ORG }),
      ).resolves.toBeUndefined()
      expect(startupRepo.findOne).toHaveBeenCalledWith({ where: { id: ORG } })
      expect(investorRepo.findOne).not.toHaveBeenCalled()
    })

    it("403s for someone else's investor profile", async () => {
      investorRepo.findOne.mockResolvedValue({ id: ORG, user_id: 'someone' })

      await expect(
        service.assertOwnsOrg(UID, { type: 'investor', id: ORG }),
      ).rejects.toThrow(ForbiddenException)
    })

    it('403s for an unknown org id', async () => {
      startupRepo.findOne.mockResolvedValue(null)

      await expect(
        service.assertOwnsOrg(UID, { type: 'startup', id: ORG }),
      ).rejects.toThrow(ForbiddenException)
    })
  })

  describe('assertCanActAs', () => {
    const ORG = '44444444-4444-4444-4444-444444444444'

    it('passes for the user themselves', async () => {
      await expect(
        service.assertCanActAs(UID, { type: 'user', id: UID }),
      ).resolves.toBeUndefined()
    })

    it('403s for another user', async () => {
      await expect(
        service.assertCanActAs(UID, { type: 'user', id: ORG }),
      ).rejects.toThrow(ForbiddenException)
    })

    it('checks org ownership for an org account', async () => {
      startupRepo.findOne.mockResolvedValue({ id: ORG, user_id: 'someone' })
      await expect(
        service.assertCanActAs(UID, { type: 'startup', id: ORG }),
      ).rejects.toThrow(ForbiddenException)
    })
  })

  describe('orgAccountSummaries', () => {
    const S1 = '55555555-5555-5555-5555-555555555555'
    const I1 = '66666666-6666-6666-6666-666666666666'

    it('batch-loads each type once and labels industry', async () => {
      startupRepo.find.mockResolvedValue([
        {
          id: S1,
          company_name: 'Acme',
          industry: 'climate',
          stage: 'seed',
          views: 0,
          connections: 0,
        },
      ])
      investorRepo.find.mockResolvedValue([
        {
          id: I1,
          firm_name: 'North Bench',
          industry: 'fintech',
          views: 0,
          connections: 0,
        },
      ])

      const map = await service.orgAccountSummaries([
        { type: 'startup', id: S1 },
        { type: 'startup', id: S1 },
        { type: 'investor', id: I1 },
      ])

      expect(startupRepo.find).toHaveBeenCalledWith({
        where: { id: In([S1]) },
      })
      expect(map.get(`startup:${S1}`)).toEqual(
        expect.objectContaining({
          name: 'Acme',
          headline: 'Climate / Seed',
          accountType: 'startup',
        }),
      )
      expect(map.get(`investor:${I1}`)).toEqual(
        expect.objectContaining({
          name: 'North Bench',
          headline: 'fintech',
          accountType: 'investor',
        }),
      )
    })

    it('skips the query for a type with no refs', async () => {
      startupRepo.find.mockResolvedValue([])

      const map = await service.orgAccountSummaries([
        { type: 'startup', id: S1 },
      ])

      expect(investorRepo.find).not.toHaveBeenCalled()
      expect(map.size).toBe(0)
    })
  })

  describe('search', () => {
    it('excludes the viewer from user results', async () => {
      const andWhere = jest.fn().mockReturnThis()
      const take = jest.fn().mockReturnThis()
      const getMany = jest.fn().mockResolvedValue([
        {
          supabaseUid: '22222222-2222-2222-2222-222222222222',
          name: 'Other',
          role: 'Founder',
          occupation: null,
          location: null,
          avatar_url: null,
          url_key: 'other-user',
          tags: [],
        },
      ])
      usersService.createOnboardedQuery.mockReturnValue({
        andWhere,
        take,
        getMany,
      })
      startupRepo.find.mockResolvedValue([])
      investorRepo.find.mockResolvedValue([])

      const result = await service.search(UID, { type: 'user' })

      expect(andWhere).toHaveBeenCalledWith('user.supabaseUid != :viewerId', {
        viewerId: UID,
      })
      expect(result.users).toHaveLength(1)
      expect(result.users[0]?.id).toBe('22222222-2222-2222-2222-222222222222')
      expect(result.users[0]?.urlKey).toBe('other-user')
      expect(result.users[0]?.profilePath).toBe('/u/other-user')
      expect(result.users[0]?.goals).toEqual([])
    })

    it('applies multi-value location and industry filters', async () => {
      const andWhere = jest.fn().mockReturnThis()
      usersService.createOnboardedQuery.mockReturnValue({
        andWhere,
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      })
      startupRepo.find.mockResolvedValue([])
      investorRepo.find.mockResolvedValue([])

      await service.search(UID, {
        type: 'all',
        location: 'austin-us,berlin-de',
        industry: 'climate,fintech',
      })

      expect(andWhere).toHaveBeenCalledWith(
        'user.location IN (:...locations)',
        { locations: ['austin-us', 'berlin-de'] },
      )
      expect(startupRepo.find).toHaveBeenCalledTimes(1)
      const findCalls = startupRepo.find.mock.calls as Array<
        [{ where: { industry: unknown } }]
      >
      const findArg = findCalls[0]?.[0]
      expect(findArg?.where.industry).toEqual(In(['climate', 'fintech']))
    })

    it('resolves public user by urlKey or uuid and returns goal keys', async () => {
      const user = {
        supabaseUid: UID,
        onboarded_at: new Date(),
        name: 'Alex Morgan',
        role: 'Founder',
        occupation: null,
        location: null,
        avatar_url: null,
        url_key: 'alex-morgan',
        tags: [
          { id: 1, key: 'raise_capital', name: 'Raise capital', kind: 'goal' },
        ],
      }
      usersService.findOnboardedByUrlKeyOrId.mockResolvedValue(user)

      followsRepo.count.mockResolvedValueOnce(3).mockResolvedValueOnce(5)

      await expect(service.getPublicUser('alex-morgan')).resolves.toEqual(
        expect.objectContaining({
          id: UID,
          urlKey: 'alex-morgan',
          profilePath: '/u/alex-morgan',
          goals: ['raise_capital'],
          occupationKey: null,
          locationKey: null,
          followersCount: 3,
          followingCount: 5,
        }),
      )
      expect(usersService.findOnboardedByUrlKeyOrId).toHaveBeenCalledWith(
        'alex-morgan',
      )
      expect(followsRepo.count).toHaveBeenCalledWith({
        where: { target_type: 'user', target_id: UID },
      })
      expect(followsRepo.count).toHaveBeenCalledWith({
        where: { follower_user_id: UID },
      })
    })

    it('returns suggestions without a query', async () => {
      const andWhere = jest.fn().mockReturnThis()
      usersService.createOnboardedQuery.mockReturnValue({
        andWhere,
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      })
      startupRepo.find.mockResolvedValue([])
      investorRepo.find.mockResolvedValue([])

      await service.search(UID, {})

      expect(startupRepo.find).toHaveBeenCalled()
      expect(investorRepo.find).toHaveBeenCalled()
      expect(andWhere).toHaveBeenCalledWith('user.supabaseUid != :viewerId', {
        viewerId: UID,
      })
    })
  })
})
