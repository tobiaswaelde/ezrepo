-- AlterEnum
ALTER TYPE "NotificationEventType" ADD VALUE 'WORK_ITEM_ACTION_REQUIRED';
ALTER TYPE "NotificationEventType" ADD VALUE 'WORK_ITEM_STATUS_CHANGED';

-- AlterTable
ALTER TABLE "notification_deliveries" ADD COLUMN "workItemId" UUID;

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_workItemId_fkey" FOREIGN KEY ("workItemId") REFERENCES "work_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
