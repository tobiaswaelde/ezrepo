-- CreateEnum
CREATE TYPE "NotificationDeliveryMode" AS ENUM ('IMMEDIATE', 'HOURLY', 'DAILY');

-- AlterTable
ALTER TABLE "notification_channels" ADD COLUMN     "deliveryMode" "NotificationDeliveryMode" NOT NULL DEFAULT 'IMMEDIATE',
ADD COLUMN     "urgentSeverity" "SecurityAlertSeverity" DEFAULT 'HIGH';

-- AlterTable
ALTER TABLE "notification_deliveries" ADD COLUMN     "digestId" UUID,
ADD COLUMN     "dueAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "notification_deliveries_status_dueAt_idx" ON "notification_deliveries"("status", "dueAt");

-- CreateIndex
CREATE INDEX "notification_deliveries_digestId_idx" ON "notification_deliveries"("digestId");

