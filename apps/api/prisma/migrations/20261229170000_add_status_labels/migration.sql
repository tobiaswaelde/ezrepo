-- AlterTable
ALTER TABLE "application_settings" ADD COLUMN     "statusLabels" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "repositories" ADD COLUMN     "labelsEnabledAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "work_items" ADD COLUMN     "appliedLabel" VARCHAR(50);
