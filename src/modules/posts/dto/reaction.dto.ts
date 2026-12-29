import { IsIn, IsUUID } from 'class-validator'
import { reactionList, reactorTypes } from '../../reactions/reactions.type'
import type { ReactionType, ReactorType } from '../../reactions/reactions.type'

/** The account a reaction belongs to. */
export class ReactorDto {
  @IsIn(reactorTypes)
  reactorType!: ReactorType

  @IsUUID()
  reactorId!: string
}

export class SetReactionDto extends ReactorDto {
  @IsIn(reactionList)
  type!: ReactionType
}
