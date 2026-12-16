-- AlterTable
ALTER TABLE "User"
  ADD COLUMN "consentAcceptedAt" TIMESTAMP(3),
  ADD COLUMN "consentVersion" TEXT,
  ADD COLUMN "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ComplaintMedia"
  ADD COLUMN "isPrivate" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Notification"
  ADD COLUMN "channel" TEXT NOT NULL DEFAULT 'IN_APP',
  ADD COLUMN "deliveryStatus" TEXT NOT NULL DEFAULT 'SENT',
  ADD COLUMN "providerMessageId" TEXT,
  ADD COLUMN "errorMessage" TEXT;

-- AlterTable
ALTER TABLE "DispatchRecord"
  ADD COLUMN "forwardingMethod" TEXT NOT NULL DEFAULT 'INTERNAL_QUEUE',
  ADD COLUMN "preparedPayloadText" TEXT,
  ADD COLUMN "manualSubmittedById" TEXT,
  ADD COLUMN "manualSubmittedAt" TIMESTAMP(3),
  ADD COLUMN "acknowledgementNote" TEXT;

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "resetAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "RateLimitBucket_resetAt_idx" ON "RateLimitBucket"("resetAt");
