-- CreateEnum
CREATE TYPE "UserGuideStatus" AS ENUM ('COMPLETED', 'SKIPPED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "guidesAutoStart" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "user_guide_states" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "guideKey" VARCHAR(64) NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "UserGuideStatus" NOT NULL,
    "userId" UUID NOT NULL,

    CONSTRAINT "user_guide_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_guide_states_userId_guideKey_key" ON "user_guide_states"("userId", "guideKey");

-- AddForeignKey
ALTER TABLE "user_guide_states" ADD CONSTRAINT "user_guide_states_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
