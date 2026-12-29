-- AlterEnum

ALTER TYPE "WorkItemStateReason" ADD VALUE 'CHECKS_FAILED';
ALTER TYPE "WorkItemStateReason" ADD VALUE 'CHECKS_MISSING';
ALTER TYPE "WorkItemStateReason" ADD VALUE 'HEAD_CHANGED';
ALTER TYPE "WorkItemStateReason" ADD VALUE 'TARGET_CHANGED';
ALTER TYPE "WorkItemStateReason" ADD VALUE 'CONFLICT';
ALTER TYPE "WorkItemStateReason" ADD VALUE 'CHECKS_NOT_PASSED';
ALTER TYPE "WorkItemStateReason" ADD VALUE 'NO_CHANGE';
ALTER TYPE "WorkItemStateReason" ADD VALUE 'NOT_ALLOWED';
ALTER TYPE "WorkItemStateReason" ADD VALUE 'SESSION_FAILED';
ALTER TYPE "WorkItemStateReason" ADD VALUE 'TIME_LIMIT';
ALTER TYPE "WorkItemStateReason" ADD VALUE 'INTERNAL';

-- AlterTable
ALTER TABLE "repositories" ADD COLUMN     "mergesEnabledAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "work_items" ADD COLUMN     "approvedHeadSha" VARCHAR(64),
ADD COLUMN     "approvedTargetBranch" VARCHAR(1024);
