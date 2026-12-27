-- AlterTable
ALTER TABLE "repositories" ADD COLUMN     "aiTimeLimitMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "codingProjectKey" TEXT;
