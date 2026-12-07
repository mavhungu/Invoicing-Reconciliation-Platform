import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import {
  calculateInvoiceTotals,
  INVOICE_STATUSES,
  INVOICE_TRANSITIONS,
  type InvoiceStatus,
} from '@invoice-reconciliation-platform/shared';
import { InvoiceStatus as PrismaInvoiceStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { InvoiceEmailService } from './invoice-email.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import type { Readable } from 'node:stream';

const MAX_DATABASE_INT = 2_147_483_647;

const invoiceInclude = {
  customer: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      billingAddress: true,
    },
  },
  lines: { orderBy: { position: 'asc' as const } },
  paymentAllocations: {
    where: { reversedAt: null },
    select: {
      id: true,
      amountCents: true,
      createdAt: true,
      payment: {
        select: {
          id: true,
          paymentDate: true,
          reference: true,
          status: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' as const },
  },
};
type InvoiceForPdf = Prisma.InvoiceGetPayload<{
  include: typeof invoiceInclude;
}>;
type TenantForPdf = {
  name: string;
  taxNumber: string | null;
  address: Prisma.JsonValue | null;
  bankDetails: Prisma.JsonValue | null;
};

function assertDatabaseAmounts(values: number[]): void {
  if (
    values.some(
      (value) =>
        !Number.isSafeInteger(value) ||
        value < -MAX_DATABASE_INT - 1 ||
        value > MAX_DATABASE_INT,
    )
  ) {
    throw new BadRequestException(
      'Invoice amount exceeds the supported database range.',
    );
  }
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invoiceEmail: InvoiceEmailService,
  ) {}

  list(tenantId: string, status?: string) {
    if (status && !INVOICE_STATUSES.includes(status as InvoiceStatus)) {
      throw new BadRequestException('Unknown invoice status.');
    }

    return this.prisma.withTenant(tenantId, (transaction) =>
      transaction.invoice.findMany({
        where: {
          tenantId,
          ...(status ? { status: status as PrismaInvoiceStatus } : {}),
        },
        include: invoiceInclude,
        orderBy: [{ issueDate: 'desc' }, { invoiceNumber: 'desc' }],
      }),
    );
  }

  async get(tenantId: string, invoiceId: string) {
    const invoice = await this.prisma.withTenant(tenantId, (transaction) =>
      transaction.invoice.findFirst({
        where: { id: invoiceId, tenantId },
        include: invoiceInclude,
      }),
    );
    if (!invoice) {
      throw new NotFoundException('Invoice not found.');
    }
    return invoice;
  }

  create(tenantId: string, actorId: string, dto: CreateInvoiceDto) {
    const totals = this.calculateTotals(dto);

    const dueDate = new Date(`${dto.dueDate.slice(0, 10)}T00:00:00.000Z`);
    const now = new Date();
    return this.prisma.withTenant(tenantId, async (transaction) => {
      const customer = await transaction.customer.findFirst({
        where: { id: dto.customerId, tenantId, archivedAt: null },
        select: { id: true, name: true },
      });
      if (!customer) {
        throw new NotFoundException(
          'Customer not found or archived for the active tenant.',
        );
      }

      const counter = await transaction.invoiceCounter.upsert({
        where: { tenantId },
        create: { tenantId, lastNumber: 1, updatedAt: now },
        update: { lastNumber: { increment: 1 }, updatedAt: now },
        select: { lastNumber: true },
      });
      const invoiceNumber = `INV-${counter.lastNumber.toString().padStart(6, '0')}`;

      const created = await transaction.invoice.create({
        data: {
          tenantId,
          customerId: customer.id,
          invoiceNumber,
          currency: dto.currency,
          dueDate,
          notes: dto.notes,
          subtotalCents: totals.subtotalCents,
          discountTotalCents: totals.discountTotalCents,
          vatTotalCents: totals.vatTotalCents,
          totalCents: totals.totalCents,
          outstandingCents: totals.totalCents,
        },
      });
      await transaction.invoiceLine.createMany({
        data: dto.lines.map((line, position) => {
          const calculated = totals.lines[position];
          return {
            tenantId,
            invoiceId: created.id,
            description: line.description,
            quantityMilli: line.quantityMilli,
            unitPriceCents: line.unitPriceCents,
            discountCents: line.discountCents ?? 0,
            vatRateBasisPoints: line.vatRateBasisPoints,
            subtotalCents: calculated.subtotalCents,
            vatCents: calculated.vatCents,
            totalCents: calculated.totalCents,
            position,
          };
        }),
      });
      const invoice = await transaction.invoice.findFirstOrThrow({
        where: { id: created.id, tenantId },
        include: invoiceInclude,
      });

      await transaction.auditLog.create({
        data: {
          tenantId,
          actorId,
          action: 'invoice.create',
          entityType: 'Invoice',
          entityId: invoice.id,
          after: {
            invoiceNumber: invoice.invoiceNumber,
            customerId: invoice.customerId,
            totalCents: invoice.totalCents,
            currency: invoice.currency,
            status: invoice.status,
          },
        },
      });
      return invoice;
    });
  }

  update(
    tenantId: string,
    actorId: string,
    invoiceId: string,
    dto: CreateInvoiceDto,
  ) {
    const totals = this.calculateTotals(dto);
    const dueDate = new Date(`${dto.dueDate.slice(0, 10)}T00:00:00.000Z`);

    return this.prisma.withTenant(tenantId, async (transaction) => {
      const current = await transaction.invoice.findFirst({
        where: { id: invoiceId, tenantId },
        select: { id: true, status: true, totalCents: true },
      });
      if (!current) {
        throw new NotFoundException('Invoice not found.');
      }
      if (current.status !== 'DRAFT') {
        throw new BadRequestException('Only draft invoices can be edited.');
      }

      const customer = await transaction.customer.findFirst({
        where: { id: dto.customerId, tenantId, archivedAt: null },
        select: { id: true, name: true },
      });
      if (!customer) {
        throw new NotFoundException(
          'Customer not found or archived for the active tenant.',
        );
      }

      const updatedCount = await transaction.invoice.updateMany({
        where: { id: invoiceId, tenantId, status: 'DRAFT' },
        data: {
          customerId: customer.id,
          currency: dto.currency,
          dueDate,
          notes: dto.notes,
          subtotalCents: totals.subtotalCents,
          discountTotalCents: totals.discountTotalCents,
          vatTotalCents: totals.vatTotalCents,
          totalCents: totals.totalCents,
          outstandingCents: totals.totalCents,
        },
      });
      if (updatedCount.count !== 1) {
        throw new BadRequestException('Only draft invoices can be edited.');
      }

      await transaction.invoiceLine.deleteMany({
        where: { tenantId, invoiceId },
      });
      await transaction.invoiceLine.createMany({
        data: dto.lines.map((line, position) => ({
          tenantId,
          invoiceId,
          description: line.description,
          quantityMilli: line.quantityMilli,
          unitPriceCents: line.unitPriceCents,
          discountCents: line.discountCents ?? 0,
          vatRateBasisPoints: line.vatRateBasisPoints,
          subtotalCents: totals.lines[position].subtotalCents,
          vatCents: totals.lines[position].vatCents,
          totalCents: totals.lines[position].totalCents,
          position,
        })),
      });

      const updated = await transaction.invoice.findFirstOrThrow({
        where: { id: invoiceId, tenantId },
        include: invoiceInclude,
      });
      await transaction.auditLog.create({
        data: {
          tenantId,
          actorId,
          action: 'invoice.update',
          entityType: 'Invoice',
          entityId: invoiceId,
          before: { totalCents: current.totalCents },
          after: {
            customerId: customer.id,
            totalCents: updated.totalCents,
            currency: updated.currency,
          },
        },
      });
      return updated;
    });
  }

  private calculateTotals(dto: CreateInvoiceDto) {
    const totals = calculateInvoiceTotals(dto.lines);
    assertDatabaseAmounts([
      totals.subtotalCents,
      totals.discountTotalCents,
      totals.vatTotalCents,
      totals.totalCents,
      ...totals.lines.flatMap((line) => [
        line.subtotalCents,
        line.discountCents,
        line.vatCents,
        line.totalCents,
      ]),
    ]);
    return totals;
  }

  transition(
    tenantId: string,
    actorId: string,
    invoiceId: string,
    nextStatus: InvoiceStatus,
    reason?: string,
  ) {
    if (!INVOICE_STATUSES.includes(nextStatus)) {
      throw new BadRequestException('Unknown invoice status.');
    }
    if (nextStatus === 'PARTIALLY_PAID' || nextStatus === 'PAID') {
      throw new BadRequestException(
        'Payment statuses are updated by payment allocations.',
      );
    }
    return this.prisma.withTenant(tenantId, async (transaction) => {
      const current = await transaction.invoice.findFirst({
        where: { id: invoiceId, tenantId },
        include: invoiceInclude,
      });
      if (!current) {
        throw new NotFoundException('Invoice not found.');
      }

      const allowed = INVOICE_TRANSITIONS[current.status as InvoiceStatus];
      if (!allowed.includes(nextStatus)) {
        throw new BadRequestException(
          `Invoice cannot transition from ${current.status} to ${nextStatus}.`,
        );
      }

      if (nextStatus === 'VOID') {
        const trimmedReason = reason?.trim();
        if (!trimmedReason) {
          throw new BadRequestException(
            'A reason is required when voiding an invoice.',
          );
        }
        reason = trimmedReason;
      }

      if (
        nextStatus === 'OVERDUE' &&
        current.dueDate.getTime() >=
          new Date(`${dateOnly(new Date())}T00:00:00.000Z`).getTime()
      ) {
        throw new BadRequestException(
          'An invoice cannot be overdue before its due date.',
        );
      }

      const update = await transaction.invoice.updateMany({
        where: { id: invoiceId, tenantId, status: current.status },
        data: {
          status: nextStatus as PrismaInvoiceStatus,
          ...(nextStatus === 'SENT' ? { sentAt: new Date() } : {}),
          ...(nextStatus === 'VOID' ? { voidedAt: new Date() } : {}),
        },
      });
      if (update.count !== 1) {
        throw new BadRequestException(
          'The invoice changed before this action completed.',
        );
      }

      const updated = await transaction.invoice.findFirstOrThrow({
        where: { id: invoiceId, tenantId },
        include: invoiceInclude,
      });

      await transaction.auditLog.create({
        data: {
          tenantId,
          actorId,
          action: `invoice.${nextStatus.toLowerCase()}`,
          entityType: 'Invoice',
          entityId: invoiceId,
          before: { status: current.status },
          after: {
            status: updated.status,
            ...(nextStatus === 'VOID' && reason ? { reason } : {}),
          },
        },
      });
      return updated;
    });
  }

  send(tenantId: string, actorId: string, invoiceId: string) {
    return this.prisma.withTenant(
      tenantId,
      async (transaction) => {
        await transaction.$queryRaw`
        SELECT "id" FROM "Invoice"
        WHERE "tenantId" = ${tenantId}::uuid AND "id" = ${invoiceId}::uuid
        FOR UPDATE
      `;
        const current = await transaction.invoice.findFirst({
          where: { id: invoiceId, tenantId },
          include: invoiceInclude,
        });
        if (!current) {
          throw new NotFoundException('Invoice not found.');
        }
        if (current.status !== 'DRAFT') {
          throw new BadRequestException('Only draft invoices can be sent.');
        }
        if (!current.customer.email) {
          throw new BadRequestException(
            'Add an email address to the customer before sending this invoice.',
          );
        }

        const tenant = await transaction.tenant.findUnique({
          where: { id: tenantId },
          select: {
            name: true,
            taxNumber: true,
            address: true,
            bankDetails: true,
          },
        });
        const pdf = await this.renderPdf(current, tenant);
        await this.invoiceEmail.sendInvoice(
          current.customer.email,
          current.invoiceNumber,
          pdf,
        );

        const update = await transaction.invoice.updateMany({
          where: { id: invoiceId, tenantId, status: 'DRAFT' },
          data: { status: 'SENT', sentAt: new Date() },
        });
        if (update.count !== 1) {
          throw new BadRequestException(
            'The invoice changed before it was sent.',
          );
        }

        const sent = await transaction.invoice.findFirstOrThrow({
          where: { id: invoiceId, tenantId },
          include: invoiceInclude,
        });
        await transaction.auditLog.create({
          data: {
            tenantId,
            actorId,
            action: 'invoice.sent',
            entityType: 'Invoice',
            entityId: invoiceId,
            before: { status: current.status },
            after: { status: sent.status, recipient: current.customer.email },
          },
        });
        return sent;
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
  }

  async createPdfStream(
    tenantId: string,
    invoiceId: string,
  ): Promise<Readable> {
    const invoice = await this.get(tenantId, invoiceId);
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, taxNumber: true, address: true, bankDetails: true },
    });
    return this.renderPdf(invoice, tenant);
  }

  private async renderPdf(
    invoice: InvoiceForPdf,
    tenant: TenantForPdf | null,
  ): Promise<Readable> {
    const { default: PDFDocument } = await import('pdfkit');
    const document = new PDFDocument({ size: 'A4', margin: 48 });
    document.fontSize(20).text(tenant?.name ?? 'Invoice');
    document.moveDown(0.5);
    if (tenant?.taxNumber) {
      document.fontSize(9).text(`Tax number: ${tenant.taxNumber}`);
    }
    if (tenant?.address && typeof tenant.address === 'object') {
      const address = tenant.address as Record<string, unknown>;
      document
        .fontSize(9)
        .text(
          [
            address['line1'],
            address['line2'],
            address['city'],
            address['postalCode'],
          ]
            .filter(
              (part): part is string =>
                typeof part === 'string' && part.length > 0,
            )
            .join(', '),
        );
    }

    document.moveDown().fontSize(14).text(`Invoice ${invoice.invoiceNumber}`);
    document.fontSize(10).text(`Issue date: ${dateOnly(invoice.issueDate)}`);
    document.text(`Due date: ${dateOnly(invoice.dueDate)}`);
    document.text(`Bill to: ${invoice.customer.name}`);
    if (invoice.customer.email) {
      document.text(invoice.customer.email);
    }
    document.moveDown();

    document
      .font('Helvetica-Bold')
      .text('Description', 48, document.y, { continued: true });
    document.text('Amount', { align: 'right' });
    document.font('Helvetica');
    for (const line of invoice.lines) {
      const amount = new Intl.NumberFormat('en-ZA', {
        style: 'currency',
        currency: invoice.currency,
      }).format(line.totalCents / 100);
      document.text(line.description, 48, document.y, { continued: true });
      document.text(amount, { align: 'right' });
      document
        .fontSize(8)
        .fillColor('#526075')
        .text(
          `Qty ${line.quantityMilli / 1000} · VAT ${line.vatRateBasisPoints / 100}%`,
        );
      document.fontSize(10).fillColor('#000000');
    }

    document.moveDown();
    const formatMoney = (cents: number) =>
      new Intl.NumberFormat('en-ZA', {
        style: 'currency',
        currency: invoice.currency,
      }).format(cents / 100);
    document.text(`Subtotal: ${formatMoney(invoice.subtotalCents)}`, {
      align: 'right',
    });
    document.text(`Discount: ${formatMoney(invoice.discountTotalCents)}`, {
      align: 'right',
    });
    document.text(`VAT: ${formatMoney(invoice.vatTotalCents)}`, {
      align: 'right',
    });
    document
      .font('Helvetica-Bold')
      .text(`Total: ${formatMoney(invoice.totalCents)}`, { align: 'right' });
    document.font('Helvetica');

    if (tenant?.bankDetails && typeof tenant.bankDetails === 'object') {
      const bank = tenant.bankDetails as Record<string, unknown>;
      const details = [
        ['Bank', bank['bankName']],
        ['Account holder', bank['accountHolder']],
        ['Account number', bank['accountNumber']],
        ['Branch code', bank['branchCode']],
      ]
        .filter(
          (entry): entry is [string, string] =>
            typeof entry[1] === 'string' && entry[1].length > 0,
        )
        .map(([label, value]) => `${label}: ${value}`);
      if (details.length) {
        document.moveDown().fontSize(9).text('Payment details');
        details.forEach((detail) => document.text(detail));
      }
    }

    if (invoice.notes) {
      document.moveDown().fontSize(9).text(`Notes: ${invoice.notes}`);
    }
    document.end();
    return document;
  }
}
