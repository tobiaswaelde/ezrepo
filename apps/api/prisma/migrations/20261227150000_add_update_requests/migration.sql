-- CreateEnum
CREATE TYPE "UpdateCancelReason" AS ENUM ('USER', 'ACCESS_LOST', 'PULL_REQUEST_CLOSED', 'VERSION_MISMATCH');

-- CreateEnum
CREATE TYPE "UpdateDecisionKind" AS ENUM ('APPLY', 'MERGE', 'AI_REPAIR', 'CANCEL');

-- CreateEnum
CREATE TYPE "UpdateJobErrorCode" AS ENUM ('VERSION_MISMATCH', 'HEAD_CHANGED', 'CHECKS_NOT_PASSED', 'RULE_FAILED', 'TIME_LIMIT', 'NOT_ALLOWED', 'INTERNAL');

-- CreateEnum
CREATE TYPE "UpdateJobKind" AS ENUM ('APPLY', 'REPAIR', 'AI_REPAIR', 'MERGE');

-- CreateEnum
CREATE TYPE "UpdateJobStatus" AS ENUM ('AVAILABLE', 'LEASED', 'SUCCEEDED', 'NO_CHANGE', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "UpdateRequestState" AS ENUM ('QUEUED', 'CHECKING', 'REPAIRING', 'NEEDS_HELP', 'AI_REPAIRING', 'AWAITING_MERGE', 'MERGING', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "update_decisions" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "kind" "UpdateDecisionKind" NOT NULL,
    "headSha" VARCHAR(64),
    "username" VARCHAR(255) NOT NULL,
    "updateRequestId" UUID NOT NULL,
    "userId" UUID,

    CONSTRAINT "update_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "update_jobs" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "kind" "UpdateJobKind" NOT NULL,
    "repairRule" VARCHAR(64) NOT NULL DEFAULT '',
    "headSha" VARCHAR(64) NOT NULL DEFAULT '',
    "status" "UpdateJobStatus" NOT NULL DEFAULT 'AVAILABLE',
    "leaseId" UUID,
    "leaseExpiresAt" TIMESTAMP(3),
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "errorCode" "UpdateJobErrorCode",
    "resultHeadSha" VARCHAR(64),
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "updateRequestId" UUID NOT NULL,

    CONSTRAINT "update_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "update_request_items" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "manager" VARCHAR(64) NOT NULL,
    "manifest" VARCHAR(512) NOT NULL,
    "packageName" VARCHAR(255) NOT NULL,
    "fromVersion" VARCHAR(128) NOT NULL,
    "toVersion" VARCHAR(128) NOT NULL,
    "updateType" "PackageUpdateType" NOT NULL,
    "updateRequestId" UUID NOT NULL,
    "packageUpdateId" UUID,
    "activePackageUpdateId" UUID,

    CONSTRAINT "update_request_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "update_requests" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "state" "UpdateRequestState" NOT NULL DEFAULT 'QUEUED',
    "stateChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updateType" "PackageUpdateType" NOT NULL,
    "cancelReason" "UpdateCancelReason",
    "pullRequestNumber" VARCHAR(255),
    "headSha" VARCHAR(64),
    "aiAttempted" BOOLEAN NOT NULL DEFAULT false,
    "failureUrl" VARCHAR(2048),
    "finishedAt" TIMESTAMP(3),
    "repositoryId" UUID NOT NULL,

    CONSTRAINT "update_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "update_decisions_updateRequestId_createdAt_idx" ON "update_decisions"("updateRequestId", "createdAt");

-- CreateIndex
CREATE INDEX "update_decisions_userId_idx" ON "update_decisions"("userId");

-- CreateIndex
CREATE INDEX "update_jobs_status_createdAt_idx" ON "update_jobs"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "update_jobs_updateRequestId_kind_repairRule_headSha_key" ON "update_jobs"("updateRequestId", "kind", "repairRule", "headSha");

-- CreateIndex
CREATE UNIQUE INDEX "update_request_items_activePackageUpdateId_key" ON "update_request_items"("activePackageUpdateId");

-- CreateIndex
CREATE INDEX "update_request_items_packageUpdateId_idx" ON "update_request_items"("packageUpdateId");

-- CreateIndex
CREATE UNIQUE INDEX "update_request_items_updateRequestId_packageUpdateId_key" ON "update_request_items"("updateRequestId", "packageUpdateId");

-- CreateIndex
CREATE INDEX "update_requests_repositoryId_state_idx" ON "update_requests"("repositoryId", "state");

-- CreateIndex
CREATE INDEX "update_requests_state_stateChangedAt_idx" ON "update_requests"("state", "stateChangedAt");

-- AddForeignKey
ALTER TABLE "update_decisions" ADD CONSTRAINT "update_decisions_updateRequestId_fkey" FOREIGN KEY ("updateRequestId") REFERENCES "update_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "update_decisions" ADD CONSTRAINT "update_decisions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "update_jobs" ADD CONSTRAINT "update_jobs_updateRequestId_fkey" FOREIGN KEY ("updateRequestId") REFERENCES "update_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "update_request_items" ADD CONSTRAINT "update_request_items_updateRequestId_fkey" FOREIGN KEY ("updateRequestId") REFERENCES "update_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "update_request_items" ADD CONSTRAINT "update_request_items_packageUpdateId_fkey" FOREIGN KEY ("packageUpdateId") REFERENCES "package_updates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "update_request_items" ADD CONSTRAINT "update_request_items_activePackageUpdateId_fkey" FOREIGN KEY ("activePackageUpdateId") REFERENCES "package_updates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "update_requests" ADD CONSTRAINT "update_requests_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
