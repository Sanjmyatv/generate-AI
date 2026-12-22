-- Invented people a user built by tapping options, reused in videos and product photos.
CREATE TABLE "Influencer" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "look" JSONB NOT NULL,
    "taskId" TEXT NOT NULL,
    "error" TEXT,
    "contentType" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "data" BYTEA,
    "uploadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Influencer_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Influencer_userId_createdAt_idx" ON "Influencer"("userId", "createdAt");

ALTER TABLE "Influencer" ADD CONSTRAINT "Influencer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
