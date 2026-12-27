-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationEventType" ADD VALUE 'UPDATE_ACTION_REQUIRED';
ALTER TYPE "NotificationEventType" ADD VALUE 'UPDATE_COMPLETED';

-- AlterTable
ALTER TABLE "notification_deliveries" ADD COLUMN     "updateRequestId" UUID;

-- AlterTable
ALTER TABLE "update_requests" ADD COLUMN     "announcedAt" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_updateRequestId_fkey" FOREIGN KEY ("updateRequestId") REFERENCES "update_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
