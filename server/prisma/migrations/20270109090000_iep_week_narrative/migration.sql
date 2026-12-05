-- CreateTable
CREATE TABLE "iep_week_narratives" (
    "id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "week_starting" DATE NOT NULL,
    "groups" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_week_narratives_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "iep_week_narratives_author_id_week_starting_key" ON "iep_week_narratives"("author_id", "week_starting");

-- AddForeignKey
ALTER TABLE "iep_week_narratives" ADD CONSTRAINT "iep_week_narratives_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
