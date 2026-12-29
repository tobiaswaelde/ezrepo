-- CreateEnum
CREATE TYPE "WorkItemDecisionKind" AS ENUM ('APPROVE', 'APPROVE_PLAN', 'REQUEST_CHANGES', 'REJECT', 'RETRY', 'WITHDRAW', 'RECONSIDER');

-- CreateEnum
CREATE TYPE "WorkItemKind" AS ENUM ('ISSUE', 'PULL_REQUEST');

-- CreateEnum
CREATE TYPE "WorkItemStateReason" AS ENUM ('FOUND', 'CONTENT_CHANGED', 'ACCESS_LOST', 'CLOSED', 'MERGED', 'REOPENED');

-- CreateEnum
CREATE TYPE "WorkItemState" AS ENUM ('NEW', 'APPROVED', 'PLANNED', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'REJECTED', 'FAILED');

-- CreateTable
CREATE TABLE "work_item_decisions" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "kind" "WorkItemDecisionKind" NOT NULL,
    "comment" VARCHAR(10000),
    "fingerprint" CHAR(64) NOT NULL,
    "username" VARCHAR(255) NOT NULL,
    "workItemId" UUID NOT NULL,
    "userId" UUID,

    CONSTRAINT "work_item_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_item_transitions" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "fromState" "WorkItemState",
    "toState" "WorkItemState" NOT NULL,
    "reason" "WorkItemStateReason",
    "workItemId" UUID NOT NULL,
    "decisionId" UUID,

    CONSTRAINT "work_item_transitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_items" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "kind" "WorkItemKind" NOT NULL,
    "state" "WorkItemState" NOT NULL DEFAULT 'NEW',
    "stateReason" "WorkItemStateReason",
    "stateChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedFingerprint" CHAR(64),
    "announcedAt" TIMESTAMP(3),
    "repositoryId" UUID NOT NULL,
    "issueId" UUID,
    "pullRequestId" UUID,
    "linkedPullRequestId" UUID,
    "updateRequestId" UUID,

    CONSTRAINT "work_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "work_item_decisions_workItemId_createdAt_idx" ON "work_item_decisions"("workItemId", "createdAt");

-- CreateIndex
CREATE INDEX "work_item_decisions_userId_idx" ON "work_item_decisions"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "work_item_transitions_decisionId_key" ON "work_item_transitions"("decisionId");

-- CreateIndex
CREATE INDEX "work_item_transitions_workItemId_createdAt_idx" ON "work_item_transitions"("workItemId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "work_items_issueId_key" ON "work_items"("issueId");

-- CreateIndex
CREATE UNIQUE INDEX "work_items_pullRequestId_key" ON "work_items"("pullRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "work_items_linkedPullRequestId_key" ON "work_items"("linkedPullRequestId");

-- CreateIndex
CREATE INDEX "work_items_repositoryId_state_stateChangedAt_idx" ON "work_items"("repositoryId", "state", "stateChangedAt");

-- CreateIndex
CREATE INDEX "work_items_state_stateChangedAt_idx" ON "work_items"("state", "stateChangedAt");

-- CreateIndex
CREATE INDEX "work_items_updateRequestId_idx" ON "work_items"("updateRequestId");

-- AddForeignKey
ALTER TABLE "work_item_decisions" ADD CONSTRAINT "work_item_decisions_workItemId_fkey" FOREIGN KEY ("workItemId") REFERENCES "work_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_item_decisions" ADD CONSTRAINT "work_item_decisions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_item_transitions" ADD CONSTRAINT "work_item_transitions_workItemId_fkey" FOREIGN KEY ("workItemId") REFERENCES "work_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_item_transitions" ADD CONSTRAINT "work_item_transitions_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "work_item_decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_pullRequestId_fkey" FOREIGN KEY ("pullRequestId") REFERENCES "pull_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_linkedPullRequestId_fkey" FOREIGN KEY ("linkedPullRequestId") REFERENCES "pull_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_updateRequestId_fkey" FOREIGN KEY ("updateRequestId") REFERENCES "update_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- List open issues and pull requests in the inbox without a notification.
INSERT INTO "work_items" ("id", "updatedAt", "kind", "state", "stateReason", "stateChangedAt", "announcedAt", "repositoryId", "issueId")
SELECT gen_random_uuid(), CURRENT_TIMESTAMP, 'ISSUE', 'NEW', 'FOUND', "providerCreatedAt", CURRENT_TIMESTAMP, "repositoryId", "id"
FROM "issues"
WHERE "state" = 'OPEN';

INSERT INTO "work_items" ("id", "updatedAt", "kind", "state", "stateReason", "stateChangedAt", "announcedAt", "repositoryId", "pullRequestId", "updateRequestId")
SELECT gen_random_uuid(), CURRENT_TIMESTAMP, 'PULL_REQUEST', 'NEW', 'FOUND', "pull_request"."providerCreatedAt", CURRENT_TIMESTAMP, "pull_request"."repositoryId", "pull_request"."id", "request"."id"
FROM "pull_requests" AS "pull_request"
LEFT JOIN "update_requests" AS "request"
  ON "request"."repositoryId" = "pull_request"."repositoryId"
  AND "request"."pullRequestNumber" = "pull_request"."number"
  AND "pull_request"."sourceBranch" = 'ezrepo/' || "request"."id"::text
WHERE "pull_request"."state" = 'OPEN';

INSERT INTO "work_item_transitions" ("id", "updatedAt", "toState", "reason", "workItemId")
SELECT gen_random_uuid(), CURRENT_TIMESTAMP, 'NEW', 'FOUND', "id"
FROM "work_items";

-- An item belongs either to an issue or to a pull request.
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_subject_check" CHECK (
  ("kind" = 'ISSUE' AND "issueId" IS NOT NULL AND "pullRequestId" IS NULL)
  OR ("kind" = 'PULL_REQUEST' AND "pullRequestId" IS NOT NULL AND "issueId" IS NULL)
);
