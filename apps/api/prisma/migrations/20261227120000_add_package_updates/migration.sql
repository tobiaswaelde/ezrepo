-- CreateEnum
CREATE TYPE "PackageUpdateState" AS ENUM ('AVAILABLE', 'GONE');

-- CreateEnum
CREATE TYPE "PackageUpdateType" AS ENUM ('MAJOR', 'MINOR', 'PATCH');

-- CreateTable
CREATE TABLE "package_inventories" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "commitSha" VARCHAR(64) NOT NULL,
    "repositoryId" UUID NOT NULL,

    CONSTRAINT "package_inventories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "package_updates" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "manager" VARCHAR(64) NOT NULL,
    "manifest" VARCHAR(512) NOT NULL,
    "packageName" VARCHAR(255) NOT NULL,
    "currentVersion" VARCHAR(128) NOT NULL,
    "newVersion" VARCHAR(128) NOT NULL,
    "updateType" "PackageUpdateType" NOT NULL,
    "engineBranch" VARCHAR(255) NOT NULL,
    "state" "PackageUpdateState" NOT NULL DEFAULT 'AVAILABLE',
    "fixesSecurityAlert" BOOLEAN NOT NULL DEFAULT false,
    "announcedAt" TIMESTAMP(3),
    "repositoryId" UUID NOT NULL,

    CONSTRAINT "package_updates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "package_inventories_repositoryId_key" ON "package_inventories"("repositoryId");

-- CreateIndex
CREATE INDEX "package_updates_repositoryId_state_fixesSecurityAlert_idx" ON "package_updates"("repositoryId", "state", "fixesSecurityAlert");

-- CreateIndex
CREATE INDEX "package_updates_state_announcedAt_idx" ON "package_updates"("state", "announcedAt");

-- CreateIndex
CREATE UNIQUE INDEX "package_updates_repositoryId_manager_manifest_packageName_c_key" ON "package_updates"("repositoryId", "manager", "manifest", "packageName", "currentVersion", "newVersion");

-- AddForeignKey
ALTER TABLE "package_inventories" ADD CONSTRAINT "package_inventories_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "package_updates" ADD CONSTRAINT "package_updates_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
