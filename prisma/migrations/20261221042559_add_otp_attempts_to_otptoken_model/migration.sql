/*
  Warnings:

  - You are about to drop the column `attempts` on the `accounts` table. All the data in the column will be lost.
  - You are about to drop the column `used` on the `accounts` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "accounts" DROP COLUMN "attempts",
DROP COLUMN "used";

-- AlterTable
ALTER TABLE "otp_tokens" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0;
