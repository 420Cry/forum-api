import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'
import { ProfilesService } from '../profiles/profiles.service'
import type { AccountRef } from '../profiles/profiles.service'
import { Reactions } from '../reactions/entities/reactions.entity'
import type { ReactionType } from '../reactions/reactions.type'
import {
  FEED_DEFAULT_LIMIT,
  FEED_MAX_LIMIT,
  FEED_MIN_LIMIT,
} from './posts.constants'
import { CreatePostDto, UpdatePostDto } from './dto/post.dto'
import { FeedQueryDto } from './dto/feed-query.dto'
import { ReactorDto, SetReactionDto } from './dto/reaction.dto'
import { Posts } from './entities/posts.entity'
import { decodeCursor, encodeCursor } from './posts.cursor'
import { toIso, toPostResponse, toReactionInfo } from './posts.mapper'
import type {
  PostFeedResponse,
  PostResponse,
  ReactionInfo,
} from './posts.mapper'

type GroupedReactionRow = {
  reactable_id: string
  type: ReactionType
  count: string
}

@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(Posts)
    private readonly postsRepo: Repository<Posts>,
    @InjectRepository(Reactions)
    private readonly reactionsRepo: Repository<Reactions>,
    private readonly profilesService: ProfilesService,
  ) {}

  async getFeed(viewerId: string, q: FeedQueryDto): Promise<PostFeedResponse> {
    const limit = Math.min(
      Math.max(q.limit ?? FEED_DEFAULT_LIMIT, FEED_MIN_LIMIT),
      FEED_MAX_LIMIT,
    )

    const cursor = q.cursor ? decodeCursor(q.cursor) : null
    if (q.cursor && !cursor) {
      throw new BadRequestException('Invalid cursor')
    }

    const reactor: AccountRef =
      q.reactorType && q.reactorId
        ? { type: q.reactorType, id: q.reactorId }
        : { type: 'user', id: viewerId }
    await this.profilesService.assertCanActAs(viewerId, reactor)

    const rows = await this.runFeedQuery(viewerId, cursor, limit + 1)

    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows
    const last = pageRows[pageRows.length - 1]
    const nextCursor =
      hasMore && last
        ? encodeCursor({ c: toIso(last.createdAt), i: last.id })
        : null

    const items = await this.hydrate(pageRows, reactor)
    return { items, nextCursor, hasMore }
  }

  /** Keyset page query, newest first, resuming after `cursor` when given. */
  private runFeedQuery(
    viewerId: string,
    cursor: { c: string; i: string } | null,
    take: number,
  ): Promise<Posts[]> {
    const qb = this.postsRepo
      .createQueryBuilder('post')
      .where('post.deletedAt IS NULL')
      .andWhere('(post.visibility = :pub OR post.created_by_user_id = :me)', {
        pub: 'public',
        me: viewerId,
      })

    if (cursor) {
      qb.andWhere(
        '(post.createdAt < :cc OR (post.createdAt = :cc AND post.id < :ci))',
        { cc: new Date(cursor.c), ci: cursor.i },
      )
    }

    return qb
      .orderBy('post.createdAt', 'DESC')
      .addOrderBy('post.id', 'DESC')
      .take(take)
      .getMany()
  }

  async createPost(
    viewerId: string,
    dto: CreatePostDto,
  ): Promise<PostResponse> {
    await this.profilesService.assertOwnsOrg(viewerId, {
      type: dto.authorType,
      id: dto.authorId,
    })
    const post = this.postsRepo.create({
      created_by_user_id: viewerId,
      author_type: dto.authorType,
      author_id: dto.authorId,
      content: dto.content,
      visibility: dto.visibility,
      image_url: dto.imageUrl ?? null,
    })
    const saved = await this.postsRepo.save(post)
    return this.hydrateOne(saved)
  }

  async updatePost(
    viewerId: string,
    postId: string,
    dto: UpdatePostDto,
  ): Promise<PostResponse> {
    const post = await this.loadOwnedPost(viewerId, postId)

    if (dto.content !== undefined) post.content = dto.content
    if (dto.visibility !== undefined) post.visibility = dto.visibility
    if ('imageUrl' in dto) post.image_url = dto.imageUrl ?? null

    const saved = await this.postsRepo.save(post)
    return this.hydrateOne(saved)
  }

  async deletePost(viewerId: string, postId: string): Promise<void> {
    const post = await this.loadOwnedPost(viewerId, postId)
    post.deletedAt = new Date()
    await this.postsRepo.save(post)
  }

  /** Creates or changes the account's reaction to a post. */
  async setReaction(
    viewerId: string,
    postId: string,
    dto: SetReactionDto,
  ): Promise<ReactionInfo> {
    const reactor: AccountRef = { type: dto.reactorType, id: dto.reactorId }
    await this.profilesService.assertCanActAs(viewerId, reactor)
    await this.assertVisiblePost(viewerId, postId)

    await this.reactionsRepo.upsert(
      {
        reacted_by_user_id: viewerId,
        reactor_type: reactor.type,
        reactor_id: reactor.id,
        type: dto.type,
        reactable_type: 'post',
        reactable_id: postId,
      },
      ['reactable_type', 'reactable_id', 'reactor_type', 'reactor_id'],
    )
    return this.reactionInfoOf(postId, reactor)
  }

  /** Removes the account's reaction; does nothing if there is none. */
  async removeReaction(
    viewerId: string,
    postId: string,
    dto: ReactorDto,
  ): Promise<ReactionInfo> {
    const reactor: AccountRef = { type: dto.reactorType, id: dto.reactorId }
    await this.profilesService.assertCanActAs(viewerId, reactor)
    await this.assertVisiblePost(viewerId, postId)

    await this.reactionsRepo.delete({
      reactor_type: reactor.type,
      reactor_id: reactor.id,
      reactable_type: 'post',
      reactable_id: postId,
    })
    return this.reactionInfoOf(postId, reactor)
  }

  /** Throws `NotFoundException` unless the post is live and visible to the viewer. */
  private async assertVisiblePost(
    viewerId: string,
    postId: string,
  ): Promise<void> {
    const post = await this.postsRepo.findOne({ where: { id: postId } })
    const visible =
      post &&
      !post.deletedAt &&
      (post.visibility === 'public' || post.created_by_user_id === viewerId)
    if (!visible) throw new NotFoundException('Post not found')
  }

  /** A live post owned by the viewer, else `NotFoundException`. */
  private async loadOwnedPost(
    viewerId: string,
    postId: string,
  ): Promise<Posts> {
    const post = await this.postsRepo.findOne({ where: { id: postId } })
    if (!post || post.deletedAt) {
      throw new NotFoundException('Post not found')
    }
    // Creator only for now; later, any member of the author org.
    if (post.created_by_user_id !== viewerId) {
      throw new NotFoundException('Post not found')
    }
    return post
  }

  /** Single-post hydrate, viewed as its author; throws if the author can't be resolved. */
  private async hydrateOne(post: Posts): Promise<PostResponse> {
    const [response] = await this.hydrate([post], {
      type: post.author_type,
      id: post.author_id,
    })
    if (!response) {
      throw new NotFoundException('Author profile not found')
    }
    return response
  }

  /** Attach author + reaction info to a batch of posts. */
  private async hydrate(
    posts: Posts[],
    reactor: AccountRef,
  ): Promise<PostResponse[]> {
    if (!posts.length) return []

    const authorByKey = await this.profilesService.orgAccountSummaries(
      posts.map((p) => ({ type: p.author_type, id: p.author_id })),
    )
    const reactionInfoById = await this.reactionInfoByPost(
      posts.map((p) => p.id),
      reactor,
    )

    const responses: PostResponse[] = []
    for (const post of posts) {
      const author = authorByKey.get(`${post.author_type}:${post.author_id}`)
      const reactionInfo = reactionInfoById.get(post.id)
      if (!author || !reactionInfo) continue
      responses.push(toPostResponse(post, author, reactionInfo))
    }
    return responses
  }

  private async reactionInfoOf(
    postId: string,
    reactor: AccountRef,
  ): Promise<ReactionInfo> {
    const byPost = await this.reactionInfoByPost([postId], reactor)
    return byPost.get(postId) ?? toReactionInfo([], null)
  }

  /** Reaction counts per post, plus the reactor's own reaction. */
  private async reactionInfoByPost(
    postIds: string[],
    reactor: AccountRef,
  ): Promise<Map<string, ReactionInfo>> {
    const grouped = await this.reactionsRepo
      .createQueryBuilder('r')
      .select('r.reactable_id', 'reactable_id')
      .addSelect('r.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('r.reactable_type = :type', { type: 'post' })
      .andWhere('r.reactable_id IN (:...postIds)', { postIds })
      .groupBy('r.reactable_id')
      .addGroupBy('r.type')
      .getRawMany<GroupedReactionRow>()

    const reactorRows = await this.reactionsRepo.find({
      where: {
        reactor_type: reactor.type,
        reactor_id: reactor.id,
        reactable_type: 'post',
        reactable_id: In(postIds),
      },
    })
    const ownReactionById = new Map<string, ReactionType>(
      reactorRows.map((row) => [row.reactable_id, row.type]),
    )

    return new Map(
      postIds.map((postId) => [
        postId,
        toReactionInfo(
          grouped.filter((row) => row.reactable_id === postId),
          ownReactionById.get(postId) ?? null,
        ),
      ]),
    )
  }
}
