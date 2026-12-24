import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Posts: `profile_id` → `created_by_user_id`, add `author_type` + `author_id`.
 * Deletes existing posts and their reactions; `down()` does not restore them.
 */
export class PostAuthorship1786160000000 implements MigrationInterface {
  name = 'PostAuthorship1786160000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "reactions" WHERE "reactable_type" = 'post'`,
    )
    await queryRunner.query(`DELETE FROM "posts"`)

    await queryRunner.query(
      `ALTER TABLE "posts" DROP CONSTRAINT "FK_9dbc2524c6f46641f5e7d107da1"`,
    )
    await queryRunner.query(
      `ALTER TABLE "posts" RENAME COLUMN "profile_id" TO "created_by_user_id"`,
    )
    await queryRunner.query(
      `ALTER TABLE "posts" ADD CONSTRAINT "FK_posts_created_by_user" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("supabaseUid") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )

    await queryRunner.query(
      `CREATE TYPE "public"."posts_author_type_enum" AS ENUM('startup', 'investor')`,
    )
    await queryRunner.query(
      `ALTER TABLE "posts" ADD "author_type" "public"."posts_author_type_enum" NOT NULL`,
    )
    await queryRunner.query(`ALTER TABLE "posts" ADD "author_id" uuid NOT NULL`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "posts" DROP COLUMN "author_id"`)
    await queryRunner.query(`ALTER TABLE "posts" DROP COLUMN "author_type"`)
    await queryRunner.query(`DROP TYPE "public"."posts_author_type_enum"`)

    await queryRunner.query(
      `ALTER TABLE "posts" DROP CONSTRAINT "FK_posts_created_by_user"`,
    )
    await queryRunner.query(
      `ALTER TABLE "posts" RENAME COLUMN "created_by_user_id" TO "profile_id"`,
    )
    await queryRunner.query(
      `ALTER TABLE "posts" ADD CONSTRAINT "FK_9dbc2524c6f46641f5e7d107da1" FOREIGN KEY ("profile_id") REFERENCES "users"("supabaseUid") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    )
  }
}
