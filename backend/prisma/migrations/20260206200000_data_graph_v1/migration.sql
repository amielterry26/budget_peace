-- Migration: Data Graph V1
-- This migration updates the schema to match the canonical data contract

-- ========================================
-- ENUM CHANGES
-- ========================================

-- Update PayScheduleMode: Remove SEMIMONTHLY_1ST_15TH, rename BIWEEKLY_FROM_DATE to BIWEEKLY
-- First update existing data, then alter the enum
UPDATE "pay_schedules" SET "mode" = 'BIWEEKLY_FROM_DATE' WHERE "mode" = 'SEMIMONTHLY_1ST_15TH';
ALTER TYPE "PayScheduleMode" RENAME VALUE 'BIWEEKLY_FROM_DATE' TO 'BIWEEKLY';
-- Note: We can't easily remove enum values in Postgres, so SEMIMONTHLY_1ST_15TH will remain unused

-- Update ExpenseCadence: Rename BIWEEKLY to PER_PAYCHECK
ALTER TYPE "ExpenseCadence" RENAME VALUE 'BIWEEKLY' TO 'PER_PAYCHECK';

-- Create new AssignmentState enum
CREATE TYPE "AssignmentState" AS ENUM ('PLANNED', 'PAID');

-- ========================================
-- TABLE CHANGES
-- ========================================

-- Rename allocations table to allocation_buckets
ALTER TABLE "allocations" RENAME TO "allocation_buckets";
ALTER INDEX "allocations_user_id_idx" RENAME TO "allocation_buckets_user_id_idx";

-- Rename occurrence_assignments table to assignments
ALTER TABLE "occurrence_assignments" RENAME TO "assignments";
ALTER INDEX "occurrence_assignments_series_id_idx" RENAME TO "assignments_series_id_idx";
ALTER INDEX "occurrence_assignments_occurrence_date_idx" RENAME TO "assignments_occurrence_date_idx";
ALTER INDEX "occurrence_assignments_user_id_series_id_occurrence_date_key" RENAME TO "assignments_user_id_series_id_occurrence_date_key";

-- Rename foreign key constraints for assignments
ALTER TABLE "assignments" DROP CONSTRAINT "occurrence_assignments_user_id_fkey";
ALTER TABLE "assignments" DROP CONSTRAINT "occurrence_assignments_series_id_fkey";
ALTER TABLE "assignments" DROP CONSTRAINT "occurrence_assignments_period_id_fkey";
ALTER TABLE "assignments" DROP CONSTRAINT "occurrence_assignments_allocation_id_fkey";

-- Re-add foreign keys with new names
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_series_id_fkey"
  FOREIGN KEY ("series_id") REFERENCES "expense_series"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_period_id_fkey"
  FOREIGN KEY ("period_id") REFERENCES "plan_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Add state and paid_at columns to assignments
ALTER TABLE "assignments" ADD COLUMN "state" "AssignmentState" NOT NULL DEFAULT 'PLANNED';
ALTER TABLE "assignments" ADD COLUMN "paid_at" TIMESTAMP(3);

-- Remove destination_type and allocation_id from assignments (no longer used)
ALTER TABLE "assignments" DROP COLUMN "destination_type";
ALTER TABLE "assignments" DROP COLUMN "allocation_id";

-- Add index on period_id for assignments
CREATE INDEX "assignments_period_id_idx" ON "assignments"("period_id");

-- Add index column to plan_periods
ALTER TABLE "plan_periods" ADD COLUMN "index" INTEGER NOT NULL DEFAULT 0;

-- Update existing plan_periods with unique index values per user
-- This assigns index values based on start_date ordering within each user
WITH indexed AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY start_date) - 1 AS new_index
  FROM "plan_periods"
)
UPDATE "plan_periods" p SET "index" = i.new_index
FROM indexed i WHERE p.id = i.id;

CREATE UNIQUE INDEX "plan_periods_user_id_index_key" ON "plan_periods"("user_id", "index");

-- Make pay_schedules user_id unique (one schedule per user)
DROP INDEX IF EXISTS "pay_schedules_user_id_idx";
ALTER TABLE "pay_schedules" ADD CONSTRAINT "pay_schedules_user_id_key" UNIQUE ("user_id");

-- Remove timezone from pay_schedules (not used)
ALTER TABLE "pay_schedules" DROP COLUMN IF EXISTS "timezone";

-- Make start_date nullable in expense_series (optional for PER_PAYCHECK)
ALTER TABLE "expense_series" ALTER COLUMN "start_date" DROP NOT NULL;

-- Remove timezone from expense_series (not used)
ALTER TABLE "expense_series" DROP COLUMN IF EXISTS "timezone";

-- Add updated_at to pay_schedules if it doesn't exist
ALTER TABLE "pay_schedules" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- ========================================
-- NEW TABLES
-- ========================================

-- Create period_allocations table for per-period leftover allocations
CREATE TABLE "period_allocations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "bucket_id" UUID NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "period_allocations_pkey" PRIMARY KEY ("id")
);

-- Add foreign keys for period_allocations
ALTER TABLE "period_allocations" ADD CONSTRAINT "period_allocations_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "period_allocations" ADD CONSTRAINT "period_allocations_period_id_fkey"
  FOREIGN KEY ("period_id") REFERENCES "plan_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "period_allocations" ADD CONSTRAINT "period_allocations_bucket_id_fkey"
  FOREIGN KEY ("bucket_id") REFERENCES "allocation_buckets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Add unique constraint and indexes for period_allocations
CREATE UNIQUE INDEX "period_allocations_user_id_period_id_bucket_id_key"
  ON "period_allocations"("user_id", "period_id", "bucket_id");
CREATE INDEX "period_allocations_period_id_idx" ON "period_allocations"("period_id");
CREATE INDEX "period_allocations_bucket_id_idx" ON "period_allocations"("bucket_id");

-- Rename allocation_buckets foreign key constraint
ALTER TABLE "allocation_buckets" DROP CONSTRAINT "allocations_user_id_fkey";
ALTER TABLE "allocation_buckets" ADD CONSTRAINT "allocation_buckets_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
