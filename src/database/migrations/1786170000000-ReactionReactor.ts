import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Reactions: `profile_id` → `reacted_by_user_id` (cascades on user delete),
 * `reacted_as` → `reactor_type` + `reactor_id`. `down()` deletes all reactions.
 */
export class ReactionReactor1786170000000 implements MigrationInterface {
  name = 'ReactionReactor1786170000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_22c684b481b8c35c1b6f2e4db3"`,
    )
    await queryRunner.query(
      `ALTER TABLE "reactions" DROP CONSTRAINT "FK_5b044028267159b4dae94f173b4"`,
    )
    await queryRunner.query(
      `ALTER TABLE "reactions" RENAME COLUMN "profile_id" TO "reacted_by_user_id"`,
    )
    await queryRunner.query(
      `ALTER TABLE "reactions" ADD CONSTRAINT "FK_reactions_reacted_by_user" FOREIGN KEY ("reacted_by_user_id") REFERENCES "users"("supabaseUid") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )

    await queryRunner.query(`ALTER TABLE "reactions" DROP COLUMN "reacted_as"`)
    await queryRunner.query(`DROP TYPE "public"."reactions_reacted_as_enum"`)
    await queryRunner.query(
      `CREATE TYPE "public"."reactions_reactor_type_enum" AS ENUM('user', 'startup', 'investor')`,
    )
    await queryRunner.query(
      `ALTER TABLE "reactions" ADD "reactor_type" "public"."reactions_reactor_type_enum" NOT NULL`,
    )
    await queryRunner.query(
      `ALTER TABLE "reactions" ADD "reactor_id" uuid NOT NULL`,
    )
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_reactions_target_reactor" ON "reactions" ("reactable_type", "reactable_id", "reactor_type", "reactor_id")`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "reactions"`)
    await queryRunner.query(`DROP INDEX "public"."UQ_reactions_target_reactor"`)
    await queryRunner.query(`ALTER TABLE "reactions" DROP COLUMN "reactor_id"`)
    await queryRunner.query(
      `ALTER TABLE "reactions" DROP COLUMN "reactor_type"`,
    )
    await queryRunner.query(`DROP TYPE "public"."reactions_reactor_type_enum"`)
    await queryRunner.query(
      `CREATE TYPE "public"."reactions_reacted_as_enum" AS ENUM('user', 'organization')`,
    )
    await queryRunner.query(
      `ALTER TABLE "reactions" ADD "reacted_as" "public"."reactions_reacted_as_enum" NOT NULL`,
    )

    await queryRunner.query(
      `ALTER TABLE "reactions" DROP CONSTRAINT "FK_reactions_reacted_by_user"`,
    )
    await queryRunner.query(
      `ALTER TABLE "reactions" RENAME COLUMN "reacted_by_user_id" TO "profile_id"`,
    )
    await queryRunner.query(
      `ALTER TABLE "reactions" ADD CONSTRAINT "FK_5b044028267159b4dae94f173b4" FOREIGN KEY ("profile_id") REFERENCES "users"("supabaseUid") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_22c684b481b8c35c1b6f2e4db3" ON "reactions" ("profile_id", "reactable_type", "reactable_id")`,
    )
  }
}
