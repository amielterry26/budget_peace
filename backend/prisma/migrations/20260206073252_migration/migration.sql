-- CreateEnum
CREATE TYPE "CardType" AS ENUM ('DEBIT', 'CREDIT', 'CASH', 'OTHER');

-- CreateEnum
CREATE TYPE "PayScheduleMode" AS ENUM ('BIWEEKLY_FROM_DATE', 'SEMIMONTHLY_1ST_15TH');

-- CreateEnum
CREATE TYPE "ExpenseCadence" AS ENUM ('MONTHLY', 'BIWEEKLY', 'ONE_TIME');

-- CreateEnum
CREATE TYPE "ExpensePriority" AS ENUM ('MANDATORY', 'FLEXIBLE');

-- CreateEnum
CREATE TYPE "ExceptionType" AS ENUM ('SKIP', 'OVERRIDE');

-- CreateEnum
CREATE TYPE "DestinationType" AS ENUM ('PERIOD', 'UNASSIGNED', 'ALLOCATION');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cards" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "last4" TEXT,
    "card_type" "CardType" NOT NULL,
    "nickname" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "allocations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pay_schedules" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "mode" "PayScheduleMode" NOT NULL,
    "start_date" DATE,
    "income_amount_cents" INTEGER NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'America/Mexico_City',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pay_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_periods" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "income_amount_cents" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_series" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "cadence" "ExpenseCadence" NOT NULL,
    "start_date" DATE NOT NULL,
    "until_date" DATE,
    "timezone" TEXT NOT NULL DEFAULT 'America/Mexico_City',
    "priority" "ExpensePriority" NOT NULL DEFAULT 'FLEXIBLE',
    "card_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_series_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_exceptions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "series_id" UUID NOT NULL,
    "occurrence_date" DATE NOT NULL,
    "type" "ExceptionType" NOT NULL,
    "override_name" TEXT,
    "override_amount_cents" INTEGER,
    "override_card_id" UUID,
    "override_priority" "ExpensePriority",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "occurrence_assignments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "series_id" UUID NOT NULL,
    "occurrence_date" DATE NOT NULL,
    "destination_type" "DestinationType" NOT NULL,
    "period_id" UUID,
    "allocation_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "occurrence_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "cards_user_id_idx" ON "cards"("user_id");

-- CreateIndex
CREATE INDEX "allocations_user_id_idx" ON "allocations"("user_id");

-- CreateIndex
CREATE INDEX "pay_schedules_user_id_idx" ON "pay_schedules"("user_id");

-- CreateIndex
CREATE INDEX "plan_periods_user_id_start_date_idx" ON "plan_periods"("user_id", "start_date");

-- CreateIndex
CREATE INDEX "expense_series_user_id_start_date_idx" ON "expense_series"("user_id", "start_date");

-- CreateIndex
CREATE INDEX "expense_series_user_id_until_date_idx" ON "expense_series"("user_id", "until_date");

-- CreateIndex
CREATE INDEX "expense_exceptions_series_id_idx" ON "expense_exceptions"("series_id");

-- CreateIndex
CREATE INDEX "expense_exceptions_occurrence_date_idx" ON "expense_exceptions"("occurrence_date");

-- CreateIndex
CREATE UNIQUE INDEX "expense_exceptions_user_id_series_id_occurrence_date_key" ON "expense_exceptions"("user_id", "series_id", "occurrence_date");

-- CreateIndex
CREATE INDEX "occurrence_assignments_series_id_idx" ON "occurrence_assignments"("series_id");

-- CreateIndex
CREATE INDEX "occurrence_assignments_occurrence_date_idx" ON "occurrence_assignments"("occurrence_date");

-- CreateIndex
CREATE UNIQUE INDEX "occurrence_assignments_user_id_series_id_occurrence_date_key" ON "occurrence_assignments"("user_id", "series_id", "occurrence_date");

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pay_schedules" ADD CONSTRAINT "pay_schedules_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_periods" ADD CONSTRAINT "plan_periods_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_series" ADD CONSTRAINT "expense_series_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_series" ADD CONSTRAINT "expense_series_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_exceptions" ADD CONSTRAINT "expense_exceptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_exceptions" ADD CONSTRAINT "expense_exceptions_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "expense_series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occurrence_assignments" ADD CONSTRAINT "occurrence_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occurrence_assignments" ADD CONSTRAINT "occurrence_assignments_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "expense_series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occurrence_assignments" ADD CONSTRAINT "occurrence_assignments_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "plan_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occurrence_assignments" ADD CONSTRAINT "occurrence_assignments_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
