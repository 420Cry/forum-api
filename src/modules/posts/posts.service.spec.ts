import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import type { AccountSummary } from '../profiles/profiles.mapper'
import { ProfilesService } from '../profiles/profiles.service'
import type { OrgRef } from '../profiles/profiles.service'
import { Reactions } from '../reactions/entities/reactions.entity'
import { Posts } from './entities/posts.entity'
import { decodeCursor, encodeCursor } from './posts.cursor'
import { PostsService } from './posts.service'

const VIEWER = '11111111-1111-1111-1111-111111111111'
const OTHER = '22222222-2222-2222-2222-222222222222'
const POST_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const POST_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const STARTUP = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
const INVESTOR = 'dddddddd-dddd-dddd-dddd-dddddddddddd'

type Chain = Record<string, jest.Mock>

function makePostsQb(rows: Partial<Posts>[]): Chain {
  const qb: Chain = {}
  for (const m of ['where', 'andWhere', 'orderBy', 'addOrderBy', 'take']) {
    qb[m] = jest.fn(() => qb)
  }
  qb.getMany = jest.fn().mockResolvedValue(rows)
  return qb
}

function makeReactionsQb(raw: unknown[]): Chain {
  const qb: Chain = {}
  for (const m of [
    'select',
    'addSelect',
    'where',
    'andWhere',
    'groupBy',
    'addGroupBy',
  ]) {
    qb[m] = jest.fn(() => qb)
  }
  qb.getRawMany = jest.fn().mockResolvedValue(raw)
  return qb
}

function orgSummary(ref: OrgRef): AccountSummary {
  return {
    id: ref.id,
    name: `${ref.type} ${ref.id.slice(0, 4)}`,
    headline: null,
    location: null,
    avatarUrl: null,
    href: `/${ref.type}/${ref.id}`,
    accountType: ref.type,
  }
}

/** Resolves every ref, or only `known` ids when given. */
function summariesFor(refs: OrgRef[], known?: string[]) {
  return new Map(
    refs
      .filter((ref) => !known || known.includes(ref.id))
      .map((ref) => [`${ref.type}:${ref.id}`, orgSummary(ref)]),
  )
}

function makePost(over: Partial<Posts>): Posts {
  return {
    id: POST_A,
    created_by_user_id: VIEWER,
    author_type: 'startup',
    author_id: STARTUP,
    content: 'hello',
    visibility: 'public',
    image_url: null,
    createdAt: new Date('2026-09-01T10:00:00.000Z'),
    updatedAt: new Date('2026-09-01T10:00:00.000Z'),
    deletedAt: null as unknown as Date,
    ...over,
  } as Posts
}

describe('PostsService', () => {
  let service: PostsService
  let postsRepo: {
    findOne: jest.Mock
    save: jest.Mock
    create: jest.Mock
    createQueryBuilder: jest.Mock
  }
  let reactionsRepo: {
    find: jest.Mock
    upsert: jest.Mock
    delete: jest.Mock
    createQueryBuilder: jest.Mock
  }
  let profilesService: {
    assertOwnsOrg: jest.Mock
    assertCanActAs: jest.Mock
    orgAccountSummaries: jest.Mock
  }
  let postsQb: Chain
  let reactionsQb: Chain

  beforeEach(async () => {
    postsQb = makePostsQb([])
    reactionsQb = makeReactionsQb([])

    postsRepo = {
      findOne: jest.fn(),
      save: jest.fn((row: unknown) => Promise.resolve(row)),
      create: jest.fn((row: unknown) => row),
      createQueryBuilder: jest.fn(() => postsQb),
    }
    reactionsRepo = {
      find: jest.fn().mockResolvedValue([]),
      upsert: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(() => reactionsQb),
    }
    profilesService = {
      assertOwnsOrg: jest.fn().mockResolvedValue(undefined),
      assertCanActAs: jest.fn().mockResolvedValue(undefined),
      orgAccountSummaries: jest.fn((refs: OrgRef[]) =>
        Promise.resolve(summariesFor(refs)),
      ),
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PostsService,
        { provide: getRepositoryToken(Posts), useValue: postsRepo },
        { provide: getRepositoryToken(Reactions), useValue: reactionsRepo },
        { provide: ProfilesService, useValue: profilesService },
      ],
    }).compile()

    service = module.get(PostsService)
  })

  describe('getFeed', () => {
    it('defaults the page size to 10 and fetches one extra row', async () => {
      await service.getFeed(VIEWER, {})
      expect(postsQb.take).toHaveBeenCalledWith(11)
    })

    it('clamps an oversized limit to the max (20)', async () => {
      await service.getFeed(VIEWER, { limit: 999 })
      expect(postsQb.take).toHaveBeenCalledWith(21)
    })

    it('always filters soft-deleted rows and scopes visibility to public + own', async () => {
      await service.getFeed(VIEWER, {})
      expect(postsQb.where).toHaveBeenCalledWith('post.deletedAt IS NULL')
      expect(postsQb.andWhere).toHaveBeenCalledWith(
        '(post.visibility = :pub OR post.created_by_user_id = :me)',
        { pub: 'public', me: VIEWER },
      )
    })

    it('sets hasMore and a resumable nextCursor when an extra row comes back', async () => {
      const rows = Array.from({ length: 11 }, (_, n) =>
        makePost({
          id: `post-${n}`,
          createdAt: new Date(Date.now() - n * 1000),
        }),
      )
      postsQb.getMany.mockResolvedValue(rows)

      const res = await service.getFeed(VIEWER, { limit: 10 })

      expect(res.items).toHaveLength(10)
      expect(res.hasMore).toBe(true)
      expect(decodeCursor(res.nextCursor)).toEqual({
        c: rows[9].createdAt.toISOString(),
        i: 'post-9',
      })
    })

    it('has no nextCursor on the last page', async () => {
      postsQb.getMany.mockResolvedValue([makePost({ id: POST_A })])
      const res = await service.getFeed(VIEWER, { limit: 10 })
      expect(res.hasMore).toBe(false)
      expect(res.nextCursor).toBeNull()
      expect(res.items).toHaveLength(1)
    })

    it('rejects a malformed cursor with 400', async () => {
      await expect(
        service.getFeed(VIEWER, { cursor: '!!!not-valid!!!' }),
      ).rejects.toBeInstanceOf(BadRequestException)
    })

    it('applies the keyset predicate from a valid cursor', async () => {
      const cursor = encodeCursor({
        c: '2026-09-01T10:30:00.000Z',
        i: POST_B,
      })
      await service.getFeed(VIEWER, { cursor })
      expect(postsQb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('post.createdAt < :cc'),
        expect.objectContaining({ ci: POST_B }),
      )
    })

    it('resolves startup and investor authors in one batch', async () => {
      postsQb.getMany.mockResolvedValue([
        makePost({ id: POST_A, author_type: 'startup', author_id: STARTUP }),
        makePost({ id: POST_B, author_type: 'investor', author_id: INVESTOR }),
      ])

      const res = await service.getFeed(VIEWER, {})

      expect(profilesService.orgAccountSummaries).toHaveBeenCalledTimes(1)
      expect(profilesService.orgAccountSummaries).toHaveBeenCalledWith([
        { type: 'startup', id: STARTUP },
        { type: 'investor', id: INVESTOR },
      ])
      expect(res.items.map((item) => item.author.accountType)).toEqual([
        'startup',
        'investor',
      ])
      expect(res.items[1].author.id).toBe(INVESTOR)
    })

    it('drops posts whose author cannot be resolved', async () => {
      postsQb.getMany.mockResolvedValue([
        makePost({ id: POST_A, author_id: STARTUP }),
        makePost({ id: POST_B, author_id: OTHER }),
      ])
      profilesService.orgAccountSummaries.mockImplementation((refs: OrgRef[]) =>
        Promise.resolve(summariesFor(refs, [STARTUP])),
      )

      const res = await service.getFeed(VIEWER, {})

      expect(res.items).toHaveLength(1)
      expect(res.items[0].author.id).toBe(STARTUP)
    })

    it('merges grouped reaction counts and the viewer reaction', async () => {
      postsQb.getMany.mockResolvedValue([makePost({ id: POST_A })])
      reactionsQb.getRawMany.mockResolvedValue([
        { reactable_id: POST_A, type: 'back', count: '3' },
        { reactable_id: POST_A, type: 'insight', count: '1' },
      ])
      reactionsRepo.find.mockResolvedValue([
        { reactable_id: POST_A, type: 'celebrate' },
      ])

      const { reactionInfo } = (await service.getFeed(VIEWER, {})).items[0]

      expect(reactionInfo.total).toBe(4)
      expect(reactionInfo.counts.back).toBe(3)
      expect(reactionInfo.counts.insight).toBe(1)
      expect(reactionInfo.counts.watch).toBe(0)
      expect(reactionInfo.viewerReaction).toBe('celebrate')
    })
  })

  describe('getFeed reactor', () => {
    const whereOf = () =>
      (reactionsRepo.find.mock.calls[0] as [{ where: Partial<Reactions> }])[0]
        .where

    beforeEach(() => {
      postsQb.getMany.mockResolvedValue([makePost({ id: POST_A })])
    })

    it('reads reactions of the personal account by default', async () => {
      await service.getFeed(VIEWER, {})
      expect(whereOf()).toMatchObject({
        reactor_type: 'user',
        reactor_id: VIEWER,
      })
    })

    it('reads reactions of the requested org', async () => {
      await service.getFeed(VIEWER, {
        reactorType: 'startup',
        reactorId: STARTUP,
      })
      expect(profilesService.assertCanActAs).toHaveBeenCalledWith(VIEWER, {
        type: 'startup',
        id: STARTUP,
      })
      expect(whereOf()).toMatchObject({
        reactor_type: 'startup',
        reactor_id: STARTUP,
      })
    })

    it('403s for an account the viewer does not own', async () => {
      profilesService.assertCanActAs.mockRejectedValue(new ForbiddenException())
      await expect(
        service.getFeed(VIEWER, { reactorType: 'user', reactorId: OTHER }),
      ).rejects.toBeInstanceOf(ForbiddenException)
      expect(postsQb.getMany).not.toHaveBeenCalled()
    })
  })

  describe('reactions', () => {
    const asStartup = { reactorType: 'startup', reactorId: STARTUP } as const

    it('upserts on the target + reactor columns and returns fresh counts', async () => {
      postsRepo.findOne.mockResolvedValue(
        makePost({ created_by_user_id: OTHER }),
      )
      reactionsQb.getRawMany.mockResolvedValue([
        { reactable_id: POST_A, type: 'back', count: '1' },
        { reactable_id: POST_A, type: 'signal', count: '1' },
      ])
      reactionsRepo.find.mockResolvedValue([
        { reactable_id: POST_A, type: 'signal' },
      ])

      const info = await service.setReaction(VIEWER, POST_A, {
        ...asStartup,
        type: 'signal',
      })

      expect(reactionsRepo.upsert).toHaveBeenCalledWith(
        {
          reacted_by_user_id: VIEWER,
          reactor_type: 'startup',
          reactor_id: STARTUP,
          type: 'signal',
          reactable_type: 'post',
          reactable_id: POST_A,
        },
        ['reactable_type', 'reactable_id', 'reactor_type', 'reactor_id'],
      )
      expect(info.total).toBe(2)
      expect(info.viewerReaction).toBe('signal')
    })

    it('403s and saves nothing for an account the viewer does not own', async () => {
      profilesService.assertCanActAs.mockRejectedValue(new ForbiddenException())
      await expect(
        service.setReaction(VIEWER, POST_A, { ...asStartup, type: 'back' }),
      ).rejects.toBeInstanceOf(ForbiddenException)
      await expect(
        service.removeReaction(VIEWER, POST_A, asStartup),
      ).rejects.toBeInstanceOf(ForbiddenException)
      expect(reactionsRepo.upsert).not.toHaveBeenCalled()
      expect(reactionsRepo.delete).not.toHaveBeenCalled()
    })

    it.each([
      ['missing', null],
      ['deleted', makePost({ deletedAt: new Date() })],
      [
        "someone else's private",
        makePost({ visibility: 'private', created_by_user_id: OTHER }),
      ],
    ])('404s for a %s post', async (_, post) => {
      postsRepo.findOne.mockResolvedValue(post)
      await expect(
        service.setReaction(VIEWER, POST_A, { ...asStartup, type: 'back' }),
      ).rejects.toBeInstanceOf(NotFoundException)
      await expect(
        service.removeReaction(VIEWER, POST_A, asStartup),
      ).rejects.toBeInstanceOf(NotFoundException)
      expect(reactionsRepo.upsert).not.toHaveBeenCalled()
      expect(reactionsRepo.delete).not.toHaveBeenCalled()
    })

    it('allows reacting to your own private post', async () => {
      postsRepo.findOne.mockResolvedValue(makePost({ visibility: 'private' }))
      await service.setReaction(VIEWER, POST_A, { ...asStartup, type: 'back' })
      expect(reactionsRepo.upsert).toHaveBeenCalledTimes(1)
    })

    it("removes only that account's reaction", async () => {
      postsRepo.findOne.mockResolvedValue(makePost({}))
      const info = await service.removeReaction(VIEWER, POST_A, asStartup)
      expect(reactionsRepo.delete).toHaveBeenCalledWith({
        reactor_type: 'startup',
        reactor_id: STARTUP,
        reactable_type: 'post',
        reactable_id: POST_A,
      })
      expect(info.viewerReaction).toBeNull()
    })
  })

  describe('createPost', () => {
    it('posts as an owned org, stamping the creator from the viewer', async () => {
      postsRepo.save.mockImplementation((row: Partial<Posts>) =>
        Promise.resolve(makePost({ ...row, id: POST_A })),
      )

      const res = await service.createPost(VIEWER, {
        authorType: 'investor',
        authorId: INVESTOR,
        content: 'gm',
        visibility: 'public',
      })

      expect(profilesService.assertOwnsOrg).toHaveBeenCalledWith(VIEWER, {
        type: 'investor',
        id: INVESTOR,
      })
      expect(postsRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          created_by_user_id: VIEWER,
          author_type: 'investor',
          author_id: INVESTOR,
          content: 'gm',
        }),
      )
      expect(res.author).toEqual(
        expect.objectContaining({ id: INVESTOR, accountType: 'investor' }),
      )
      expect(res.reactionInfo).toEqual({
        total: 0,
        counts: { back: 0, watch: 0, signal: 0, celebrate: 0, insight: 0 },
        viewerReaction: null,
      })
    })

    it('403s and saves nothing when the viewer does not own the org', async () => {
      profilesService.assertOwnsOrg.mockRejectedValue(new ForbiddenException())

      await expect(
        service.createPost(VIEWER, {
          authorType: 'startup',
          authorId: STARTUP,
          content: 'gm',
          visibility: 'public',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException)
      expect(postsRepo.save).not.toHaveBeenCalled()
    })
  })

  describe('updatePost', () => {
    it('404s when the post is missing', async () => {
      postsRepo.findOne.mockResolvedValue(null)
      await expect(
        service.updatePost(VIEWER, POST_A, { content: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException)
    })

    it('404s when the post is soft-deleted', async () => {
      postsRepo.findOne.mockResolvedValue(
        makePost({ id: POST_A, deletedAt: new Date() }),
      )
      await expect(
        service.updatePost(VIEWER, POST_A, { content: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException)
    })

    it('404s when the viewer is not the creator (no existence leak)', async () => {
      postsRepo.findOne.mockResolvedValue(
        makePost({ id: POST_A, created_by_user_id: OTHER }),
      )
      await expect(
        service.updatePost(VIEWER, POST_A, { content: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException)
    })

    it('applies only the provided fields and keeps the rest', async () => {
      postsRepo.findOne.mockResolvedValue(
        makePost({
          id: POST_A,
          created_by_user_id: VIEWER,
          content: 'old',
          visibility: 'private',
          image_url: 'https://cdn.example.com/x.jpg',
        }),
      )
      await service.updatePost(VIEWER, POST_A, { content: 'new' })

      expect(postsRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          content: 'new',
          visibility: 'private',
          image_url: 'https://cdn.example.com/x.jpg',
        }),
      )
    })

    it('clears image_url when imageUrl is explicitly null', async () => {
      postsRepo.findOne.mockResolvedValue(
        makePost({
          id: POST_A,
          created_by_user_id: VIEWER,
          image_url: 'https://cdn.example.com/x.jpg',
        }),
      )
      await service.updatePost(VIEWER, POST_A, { imageUrl: null })

      expect(postsRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ image_url: null }),
      )
    })
  })

  describe('deletePost', () => {
    it('soft-deletes an owned post', async () => {
      const post = makePost({ id: POST_A, created_by_user_id: VIEWER })
      postsRepo.findOne.mockResolvedValue(post)

      await service.deletePost(VIEWER, POST_A)

      expect(postsRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: POST_A }),
      )
      expect(post.deletedAt).toBeInstanceOf(Date)
    })

    it('404s for a non-creator', async () => {
      postsRepo.findOne.mockResolvedValue(
        makePost({ id: POST_A, created_by_user_id: OTHER }),
      )
      await expect(service.deletePost(VIEWER, POST_A)).rejects.toBeInstanceOf(
        NotFoundException,
      )
    })
  })
})
