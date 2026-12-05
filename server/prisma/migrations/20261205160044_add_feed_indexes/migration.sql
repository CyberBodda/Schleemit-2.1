-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- AlterTable
ALTER TABLE "posts" ADD COLUMN     "hot" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "score" INTEGER NOT NULL DEFAULT 0;

-- Fill the new columns for posts that already exist (hand-written: Prisma can't
-- know about data). Same formula as recalculatePostScore() in routes/posts.ts.
UPDATE "posts" p
SET "score" = t.total,
    "hot" = sign(t.total::float8) * log(greatest(abs(t.total::float8), 1))
            + extract(epoch FROM p."created_at") / 45000.0
FROM (
  SELECT po."id", COALESCE(SUM(v."value"), 0)::int AS total
  FROM "posts" po LEFT JOIN "post_votes" v ON v."post_id" = po."id"
  GROUP BY po."id"
) t
WHERE t."id" = p."id";

-- CreateIndex
CREATE INDEX "comments_author_id_created_at_idx" ON "comments"("author_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "posts_created_at_id_idx" ON "posts"("created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "posts_community_id_created_at_id_idx" ON "posts"("community_id", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "posts_score_created_at_id_idx" ON "posts"("score" DESC, "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "posts_hot_created_at_id_idx" ON "posts"("hot" DESC, "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "posts_community_id_score_created_at_id_idx" ON "posts"("community_id", "score" DESC, "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "posts_community_id_hot_created_at_id_idx" ON "posts"("community_id", "hot" DESC, "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "posts_author_id_created_at_idx" ON "posts"("author_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "posts_title_idx" ON "posts" USING GIN ("title" gin_trgm_ops);
