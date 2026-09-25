-- CreateTable: pending Google account-link challenge (Req 4.3-4.5)
CREATE TABLE "LinkChallenge" (
    "id" TEXT NOT NULL,
    "challengeHash" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LinkChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LinkChallenge_challengeHash_key" ON "LinkChallenge"("challengeHash");

-- CreateIndex
CREATE INDEX "LinkChallenge_accountId_idx" ON "LinkChallenge"("accountId");

-- CreateIndex
CREATE INDEX "LinkChallenge_expiresAt_idx" ON "LinkChallenge"("expiresAt");
