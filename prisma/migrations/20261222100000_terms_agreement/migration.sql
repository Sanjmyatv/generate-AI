-- When each user agreed to the terms and which version, and the version in force for each payment.
ALTER TABLE "User" ADD COLUMN "termsAcceptedAt" TIMESTAMP(3), ADD COLUMN "termsVersion" TEXT;
ALTER TABLE "Payment" ADD COLUMN "termsVersion" TEXT;
