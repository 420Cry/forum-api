import { User } from '../../users/entities'
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'
import { postAuthorTypes, postVisibility } from '../posts.type'
import type { PostAuthorType, VisibilityType } from '../posts.type'

@Entity('posts')
@Index(['createdAt', 'id'], { unique: true })
export class Posts {
  @PrimaryGeneratedColumn('uuid')
  id: string

  @Column('uuid')
  created_by_user_id: string

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'created_by_user_id' })
  creator: User

  @Column({
    type: 'enum',
    enum: postAuthorTypes,
  })
  author_type: PostAuthorType

  /** Startup or investor profile id, per `author_type`. */
  @Column('uuid')
  author_id: string

  @Column('text')
  content: string

  @Column({
    type: 'enum',
    enum: postVisibility,
  })
  visibility: VisibilityType

  @Column({ type: 'varchar', nullable: true })
  image_url?: string | null

  @CreateDateColumn()
  createdAt!: Date

  @UpdateDateColumn()
  updatedAt!: Date

  @Column({ nullable: true, default: null })
  deletedAt!: Date
}
