import { Type } from 'class-transformer'
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateIf,
} from 'class-validator'
import { reactorTypes } from '../../reactions/reactions.type'
import type { ReactorType } from '../../reactions/reactions.type'

const hasReactor = (q: FeedQueryDto) =>
  q.reactorType !== undefined || q.reactorId !== undefined

/** Query params for `GET /posts`; the service clamps `limit` to its ceiling. */
export class FeedQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be an integer' })
  @Min(1, { message: 'limit must be at least 1' })
  limit?: number

  @IsOptional()
  @IsString()
  cursor?: string

  /** Account whose reactions fill `viewerReaction`; needs `reactorId` too. */
  @ValidateIf(hasReactor)
  @IsIn(reactorTypes)
  reactorType?: ReactorType

  @ValidateIf(hasReactor)
  @IsUUID()
  reactorId?: string
}
