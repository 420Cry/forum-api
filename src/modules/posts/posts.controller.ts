import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import type { AuthUser, RequestWithUser } from '../auth/auth.types'
import { RequiresOnboarded } from '../users/decorators/requires-onboarded.decorator'
import { CreatePostDto, UpdatePostDto } from './dto/post.dto'
import { FeedQueryDto } from './dto/feed-query.dto'
import { ReactorDto, SetReactionDto } from './dto/reaction.dto'
import { PostsService } from './posts.service'

@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Get()
  @RequiresOnboarded()
  feed(@Query() query: FeedQueryDto, @Req() req: RequestWithUser) {
    const { id } = req.user as AuthUser
    return this.postsService.getFeed(id, query)
  }

  @Post()
  @RequiresOnboarded()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async create(@Body() dto: CreatePostDto, @Req() req: RequestWithUser) {
    const { id } = req.user as AuthUser
    const post = await this.postsService.createPost(id, dto)
    return { success: true, post }
  }

  @Patch(':id')
  @RequiresOnboarded()
  async update(
    @Param('id', ParseUUIDPipe) postId: string,
    @Body() dto: UpdatePostDto,
    @Req() req: RequestWithUser,
  ) {
    const { id } = req.user as AuthUser
    const post = await this.postsService.updatePost(id, postId, dto)
    return { success: true, post }
  }

  @Delete(':id')
  @RequiresOnboarded()
  async remove(
    @Param('id', ParseUUIDPipe) postId: string,
    @Req() req: RequestWithUser,
  ) {
    const { id } = req.user as AuthUser
    await this.postsService.deletePost(id, postId)
    return { success: true }
  }

  @Put(':id/reaction')
  @RequiresOnboarded()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async setReaction(
    @Param('id', ParseUUIDPipe) postId: string,
    @Body() dto: SetReactionDto,
    @Req() req: RequestWithUser,
  ) {
    const { id } = req.user as AuthUser
    const reactionInfo = await this.postsService.setReaction(id, postId, dto)
    return { success: true, reactionInfo }
  }

  @Delete(':id/reaction')
  @RequiresOnboarded()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async removeReaction(
    @Param('id', ParseUUIDPipe) postId: string,
    @Query() dto: ReactorDto,
    @Req() req: RequestWithUser,
  ) {
    const { id } = req.user as AuthUser
    const reactionInfo = await this.postsService.removeReaction(id, postId, dto)
    return { success: true, reactionInfo }
  }
}
