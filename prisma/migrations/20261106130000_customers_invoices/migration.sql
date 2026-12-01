BEGIN;

ALTER TABLE "Tenant"
    ADD COLUMN "taxNumber" TEXT,
    ADD COLUMN "address" JSONB,
    ADD COLUMN "bankDetails" JSONB;

CREATE TYPE "InvoiceStatus" AS ENUM (
    'DRAFT',
    'SENT',
    'PARTIALLY_PAID',
    'PAID',
    'OVERDUE',
    'VOID'
);

CREATE TABLE "Customer" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "taxNumber" TEXT,
    "billingAddress" JSONB,
    "payerNames" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Customer_tenantId_id_key" UNIQUE ("tenantId", "id"),
    CONSTRAINT "Customer_tenantId_fkey" FOREIGN KEY ("tenantId")
        REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "Customer_tenantId_archivedAt_name_idx"
    ON "Customer"("tenantId", "archivedAt", "name");
CREATE INDEX "Customer_tenantId_email_idx"
    ON "Customer"("tenantId", "email");

CREATE TABLE "InvoiceCounter" (
    "tenantId" UUID NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "InvoiceCounter_pkey" PRIMARY KEY ("tenantId"),
    CONSTRAINT "InvoiceCounter_tenantId_fkey" FOREIGN KEY ("tenantId")
        REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Invoice" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "issueDate" DATE NOT NULL DEFAULT CURRENT_DATE,
    "dueDate" DATE NOT NULL,
    "subtotalCents" INTEGER NOT NULL,
    "discountTotalCents" INTEGER NOT NULL,
    "vatTotalCents" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "outstandingCents" INTEGER NOT NULL,
    "notes" TEXT,
    "sentAt" TIMESTAMPTZ(3),
    "voidedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Invoice_tenantId_id_key" UNIQUE ("tenantId", "id"),
    CONSTRAINT "Invoice_tenantId_invoiceNumber_key" UNIQUE ("tenantId", "invoiceNumber"),
    CONSTRAINT "Invoice_tenantId_fkey" FOREIGN KEY ("tenantId")
        REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Invoice_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId")
        REFERENCES "Customer"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "Invoice_tenantId_status_dueDate_idx"
    ON "Invoice"("tenantId", "status", "dueDate");
CREATE INDEX "Invoice_tenantId_customerId_issueDate_idx"
    ON "Invoice"("tenantId", "customerId", "issueDate");

CREATE TABLE "InvoiceLine" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "quantityMilli" INTEGER NOT NULL,
    "unitPriceCents" INTEGER NOT NULL,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "vatRateBasisPoints" INTEGER NOT NULL,
    "subtotalCents" INTEGER NOT NULL,
    "vatCents" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "InvoiceLine_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "InvoiceLine_tenantId_fkey" FOREIGN KEY ("tenantId")
        REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InvoiceLine_tenantId_invoiceId_fkey" FOREIGN KEY ("tenantId", "invoiceId")
        REFERENCES "Invoice"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InvoiceLine_discountCents_check" CHECK ("discountCents" >= 0),
    CONSTRAINT "InvoiceLine_vatRateBasisPoints_check" CHECK ("vatRateBasisPoints" BETWEEN 0 AND 10000),
    CONSTRAINT "InvoiceLine_position_check" CHECK ("position" >= 0)
);

CREATE INDEX "InvoiceLine_tenantId_invoiceId_position_idx"
    ON "InvoiceLine"("tenantId", "invoiceId", "position");

ALTER TABLE "Customer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Customer" FORCE ROW LEVEL SECURITY;
CREATE POLICY "Customer_tenant_isolation" ON "Customer"
    USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID)
    WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID);

ALTER TABLE "InvoiceCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InvoiceCounter" FORCE ROW LEVEL SECURITY;
CREATE POLICY "InvoiceCounter_tenant_isolation" ON "InvoiceCounter"
    USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID)
    WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID);

ALTER TABLE "Invoice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Invoice" FORCE ROW LEVEL SECURITY;
CREATE POLICY "Invoice_tenant_isolation" ON "Invoice"
    USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID)
    WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID);

ALTER TABLE "InvoiceLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InvoiceLine" FORCE ROW LEVEL SECURITY;
CREATE POLICY "InvoiceLine_tenant_isolation" ON "InvoiceLine"
    USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID)
    WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::UUID);

COMMIT;
