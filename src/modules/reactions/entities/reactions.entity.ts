import { User } from '../../users/entities'
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Index,
} from 'typeorm'
import { reactableContent, reactionList, reactorTypes } from '../reactions.type'
import type {
  ReactionType,
  ReactableType,
  ReactorType,
} from '../reactions.type'

@Entity('reactions')
@Index(
  'UQ_reactions_target_reactor',
  ['reactable_type', 'reactable_id', 'reactor_type', 'reactor_id'],
  { unique: true },
)
export class Reactions {
  @PrimaryGeneratedColumn()
  id!: string

  @Column('uuid')
  reacted_by_user_id!: string

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reacted_by_user_id' })
  user!: User

  @Column({
    type: 'enum',
    enum: reactorTypes,
  })
  reactor_type!: ReactorType

  /** User, startup or investor profile id, per `reactor_type`. */
  @Column('uuid')
  reactor_id!: string

  @Column({
    type: 'enum',
    enum: reactionList,
  })
  type!: ReactionType

  @Column({
    type: 'enum',
    enum: reactableContent,
  })
  reactable_type!: ReactableType

  @Column('uuid')
  reactable_id!: string

  @CreateDateColumn()
  createdAt!: Date
}
