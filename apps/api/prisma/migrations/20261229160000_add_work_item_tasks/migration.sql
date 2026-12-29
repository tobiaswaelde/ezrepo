-- CreateEnum
CREATE TYPE "WorkItemTaskErrorCode" AS ENUM ('HEAD_CHANGED', 'TARGET_CHANGED', 'CONFLICT', 'CHECKS_NOT_PASSED', 'NO_CHANGE', 'NOT_ALLOWED', 'SESSION_FAILED', 'TIME_LIMIT', 'INTERNAL');

-- CreateEnum
CREATE TYPE "WorkItemTaskKind" AS ENUM ('LABEL', 'MERGE', 'PLAN', 'IMPLEMENT');

-- CreateEnum
CREATE TYPE "WorkItemTaskStatus" AS ENUM ('AVAILABLE', 'LEASED', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "work_item_tasks" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "kind" "WorkItemTaskKind" NOT NULL,
    "key" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "WorkItemTaskStatus" NOT NULL DEFAULT 'AVAILABLE',
    "leaseId" UUID,
    "leaseExpiresAt" TIMESTAMP(3),
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "errorCode" "WorkItemTaskErrorCode",
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "workItemId" UUID NOT NULL,
    "decisionId" UUID,

    CONSTRAINT "work_item_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "work_item_tasks_status_createdAt_idx" ON "work_item_tasks"("status", "createdAt");

-- CreateIndex
CREATE INDEX "work_item_tasks_decisionId_idx" ON "work_item_tasks"("decisionId");

-- CreateIndex
CREATE UNIQUE INDEX "work_item_tasks_workItemId_kind_key_key" ON "work_item_tasks"("workItemId", "kind", "key");

-- AddForeignKey
ALTER TABLE "work_item_tasks" ADD CONSTRAINT "work_item_tasks_workItemId_fkey" FOREIGN KEY ("workItemId") REFERENCES "work_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_item_tasks" ADD CONSTRAINT "work_item_tasks_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "work_item_decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
