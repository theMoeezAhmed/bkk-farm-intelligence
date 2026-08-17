-- CreateTable
CREATE TABLE "advisory_embeddings" (
    "id" TEXT NOT NULL,
    "bkkAdvisoryId" TEXT NOT NULL,
    "cropTitle" TEXT,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advisory_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "advisory_embeddings_bkkAdvisoryId_key" ON "advisory_embeddings"("bkkAdvisoryId");
