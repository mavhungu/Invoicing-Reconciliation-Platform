-- Phase 3: payments automation and accounts

CREATE TYPE "RecurringFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY');
CREATE TYPE "RecurringInvoiceStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');

ALTER TABLE "Tenant"
    ADD COLUMN "reminderDays" INTEGER[] NOT NULL DEFAULT ARRAY[7, 1];

CREATE TABLE "RecurringInvoice" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "dueDays" INTEGER NOT NULL DEFAULT 30,
    "frequency" "RecurringFrequency" NOT NULL,
    "status" "RecurringInvoiceStatus" NOT NULL DEFAULT 'ACTIVE',
    "templateLines" JSONB NOT NULL,
    "notes" TEXT,
    "nextRunAt" TIMESTAMPTZ(3) NOT NULL,
    "lastRunAt" TIMESTAMPTZ(3),
    "endAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "RecurringInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RecurringInvoiceRun" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "recurringInvoiceId" UUID NOT NULL,
    "periodKey" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RecurringInvoiceRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReminderLog" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "scheduleKey" TEXT NOT NULL,
    "sentAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReminderLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BankAccount" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "institution" TEXT,
    "accountNumberLast4" VARCHAR(4),
    "currency" VARCHAR(3) NOT NULL,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RecurringInvoice_tenantId_id_key" ON "RecurringInvoice"("tenantId", "id");
CREATE INDEX "RecurringInvoice_tenantId_status_nextRunAt_idx" ON "RecurringInvoice"("tenantId", "status", "nextRunAt");
CREATE INDEX "RecurringInvoice_tenantId_customerId_idx" ON "RecurringInvoice"("tenantId", "customerId");

CREATE UNIQUE INDEX "RecurringInvoiceRun_tenantId_recurringInvoiceId_periodKey_key"
    ON "RecurringInvoiceRun"("tenantId", "recurringInvoiceId", "periodKey");
CREATE INDEX "RecurringInvoiceRun_tenantId_recurringInvoiceId_idx" ON "RecurringInvoiceRun"("tenantId", "recurringInvoiceId");

CREATE UNIQUE INDEX "ReminderLog_tenantId_invoiceId_scheduleKey_key"
    ON "ReminderLog"("tenantId", "invoiceId", "scheduleKey");
CREATE INDEX "ReminderLog_tenantId_invoiceId_idx" ON "ReminderLog"("tenantId", "invoiceId");

CREATE UNIQUE INDEX "BankAccount_tenantId_id_key" ON "BankAccount"("tenantId", "id");
CREATE INDEX "BankAccount_tenantId_archivedAt_idx" ON "BankAccount"("tenantId", "archivedAt");

ALTER TABLE "RecurringInvoice"
    ADD CONSTRAINT "RecurringInvoice_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RecurringInvoice"
    ADD CONSTRAINT "RecurringInvoice_tenantId_customerId_fkey"
    FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RecurringInvoiceRun"
    ADD CONSTRAINT "RecurringInvoiceRun_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RecurringInvoiceRun"
    ADD CONSTRAINT "RecurringInvoiceRun_tenantId_recurringInvoiceId_fkey"
    FOREIGN KEY ("tenantId", "recurringInvoiceId") REFERENCES "RecurringInvoice"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReminderLog"
    ADD CONSTRAINT "ReminderLog_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BankAccount"
    ADD CONSTRAINT "BankAccount_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Payment" FORCE ROW LEVEL SECURITY;
CREATE POLICY "Payment_tenant_isolation" ON "Payment"
    USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID)
    WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID);

ALTER TABLE "PaymentAllocation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PaymentAllocation" FORCE ROW LEVEL SECURITY;
CREATE POLICY "PaymentAllocation_tenant_isolation" ON "PaymentAllocation"
    USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID)
    WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID);

ALTER TABLE "RecurringInvoice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RecurringInvoice" FORCE ROW LEVEL SECURITY;
CREATE POLICY "RecurringInvoice_tenant_isolation" ON "RecurringInvoice"
    USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID)
    WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID);

ALTER TABLE "RecurringInvoiceRun" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RecurringInvoiceRun" FORCE ROW LEVEL SECURITY;
CREATE POLICY "RecurringInvoiceRun_tenant_isolation" ON "RecurringInvoiceRun"
    USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID)
    WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID);

ALTER TABLE "ReminderLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReminderLog" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ReminderLog_tenant_isolation" ON "ReminderLog"
    USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID)
    WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID);

ALTER TABLE "BankAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BankAccount" FORCE ROW LEVEL SECURITY;
CREATE POLICY "BankAccount_tenant_isolation" ON "BankAccount"
    USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID)
    WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID);
