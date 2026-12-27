-- CreateTable
CREATE TABLE "runner_repositories" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "repairRules" TEXT[],
    "runnerId" UUID NOT NULL,
    "repositoryId" UUID NOT NULL,

    CONSTRAINT "runner_repositories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "runners" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "tokenPrefix" VARCHAR(24) NOT NULL,
    "lastSeenAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "runners_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "runner_repositories_repositoryId_key" ON "runner_repositories"("repositoryId");

-- CreateIndex
CREATE INDEX "runner_repositories_runnerId_idx" ON "runner_repositories"("runnerId");

-- CreateIndex
CREATE UNIQUE INDEX "runners_tokenHash_key" ON "runners"("tokenHash");

-- AddForeignKey
ALTER TABLE "runner_repositories" ADD CONSTRAINT "runner_repositories_runnerId_fkey" FOREIGN KEY ("runnerId") REFERENCES "runners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "runner_repositories" ADD CONSTRAINT "runner_repositories_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
