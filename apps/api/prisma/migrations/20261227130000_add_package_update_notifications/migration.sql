-- AlterEnum
ALTER TYPE "NotificationEventType" ADD VALUE 'PACKAGE_UPDATE_AVAILABLE';

-- AlterTable
ALTER TABLE "notification_deliveries" ADD COLUMN     "packageUpdateId" UUID;

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_packageUpdateId_fkey" FOREIGN KEY ("packageUpdateId") REFERENCES "package_updates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
