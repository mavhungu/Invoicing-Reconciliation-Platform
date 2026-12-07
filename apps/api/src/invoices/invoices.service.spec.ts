import { BadRequestException } from '@nestjs/common';
import { InvoiceStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { InvoiceEmailService } from './invoice-email.service';
import { InvoicesService } from './invoices.service';

describe('InvoicesService', () => {
  const tenantId = 'c0a80101-0000-4000-8000-000000000001';
  const actorId = 'c0a80101-0000-4000-8000-000000000002';
  const customerId = 'c0a80101-0000-4000-8000-000000000003';
  const invoiceId = 'c0a80101-0000-4000-8000-000000000004';
  let prisma: { withTenant: jest.Mock };
  let transaction: {
    $queryRaw: jest.Mock;
    customer: { findFirst: jest.Mock };
    tenant: { findUnique: jest.Mock };
    invoiceCounter: { upsert: jest.Mock };
    invoice: {
      create: jest.Mock;
      findFirst: jest.Mock;
      findFirstOrThrow: jest.Mock;
      updateMany: jest.Mock;
    };
    invoiceLine: { deleteMany: jest.Mock; createMany: jest.Mock };
    auditLog: { create: jest.Mock };
  };
  let invoiceEmail: { sendInvoice: jest.Mock };
  let service: InvoicesService;

  beforeEach(() => {
    transaction = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      customer: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: customerId, name: 'Acme' }),
      },
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          name: 'Acme',
          taxNumber: null,
          address: null,
          bankDetails: null,
        }),
      },
      invoiceCounter: {
        upsert: jest.fn().mockResolvedValue({ lastNumber: 1 }),
      },
      invoice: {
        create: jest.fn().mockResolvedValue({
          id: invoiceId,
          invoiceNumber: 'INV-000001',
          totalCents: 11_500,
        }),
        findFirst: jest.fn(),
        findFirstOrThrow: jest.fn().mockResolvedValue({
          id: invoiceId,
          invoiceNumber: 'INV-000001',
          totalCents: 11_500,
          currency: 'ZAR',
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      invoiceLine: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
      auditLog: { create: jest.fn() },
    };
    prisma = {
      withTenant: jest.fn((_tenantId, callback) => callback(transaction)),
    };
    invoiceEmail = { sendInvoice: jest.fn().mockResolvedValue(undefined) };
    service = new InvoicesService(
      prisma as unknown as PrismaService,
      invoiceEmail as unknown as InvoiceEmailService,
    );
  });

  it('updates draft invoice totals and replaces lines transactionally', async () => {
    transaction.invoice.findFirst.mockResolvedValue({
      id: invoiceId,
      status: InvoiceStatus.DRAFT,
      totalCents: 10_000,
    });

    await service.update(tenantId, actorId, invoiceId, {
      customerId,
      currency: 'ZAR',
      dueDate: '2026-12-01',
      lines: [
        {
          description: 'Consulting',
          quantityMilli: 1_000,
          unitPriceCents: 10_000,
          discountCents: 0,
          vatRateBasisPoints: 1_500,
        },
      ],
    });

    expect(transaction.invoice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: invoiceId, tenantId, status: 'DRAFT' },
        data: expect.objectContaining({
          subtotalCents: 10_000,
          vatTotalCents: 1_500,
          totalCents: 11_500,
          outstandingCents: 11_500,
        }),
      }),
    );
    expect(transaction.invoiceLine.deleteMany).toHaveBeenCalledWith({
      where: { tenantId, invoiceId },
    });
    expect(transaction.invoiceLine.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            invoiceId,
            tenantId,
            subtotalCents: 10_000,
            vatCents: 1_500,
            totalCents: 11_500,
            position: 0,
          }),
        ],
      }),
    );
    expect(transaction.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'invoice.update',
          entityId: invoiceId,
        }),
      }),
    );
  });

  it('calculates lines and allocates the next tenant invoice number in the transaction', async () => {
    await service.create(tenantId, actorId, {
      customerId,
      currency: 'ZAR',
      dueDate: '2026-12-01',
      lines: [
        {
          description: 'Consulting',
          quantityMilli: 1_000,
          unitPriceCents: 10_000,
          discountCents: 0,
          vatRateBasisPoints: 1_500,
        },
      ],
    });

    expect(prisma.withTenant).toHaveBeenCalledWith(
      tenantId,
      expect.any(Function),
    );
    expect(transaction.invoiceCounter.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId },
        create: expect.objectContaining({ lastNumber: 1 }),
        update: { lastNumber: { increment: 1 }, updatedAt: expect.any(Date) },
      }),
    );
    expect(transaction.invoice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          invoiceNumber: 'INV-000001',
          subtotalCents: 10_000,
          vatTotalCents: 1_500,
          totalCents: 11_500,
          outstandingCents: 11_500,
        }),
      }),
    );
    expect(transaction.invoiceLine.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            invoiceId,
            tenantId,
            subtotalCents: 10_000,
            vatCents: 1_500,
            totalCents: 11_500,
            position: 0,
          }),
        ],
      }),
    );
    expect(transaction.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'invoice.create',
          entityId: invoiceId,
        }),
      }),
    );
  });

  it('rejects invalid invoice lifecycle transitions', async () => {
    transaction.invoice.findFirst.mockResolvedValue({
      id: invoiceId,
      status: InvoiceStatus.DRAFT,
      dueDate: new Date('2026-12-01T00:00:00.000Z'),
    });

    expect(() =>
      service.transition(tenantId, actorId, invoiceId, 'PAID'),
    ).toThrow(BadRequestException);
    expect(prisma.withTenant).not.toHaveBeenCalled();
    expect(transaction.invoice.updateMany).not.toHaveBeenCalled();
  });

  it('sends a draft invoice PDF and records the sent transition', async () => {
    const invoice = {
      id: invoiceId,
      invoiceNumber: 'INV-000001',
      status: InvoiceStatus.DRAFT,
      issueDate: new Date('2026-11-30T00:00:00.000Z'),
      dueDate: new Date('2026-12-30T00:00:00.000Z'),
      customer: { id: customerId, name: 'Acme', email: 'accounts@acme.test' },
      lines: [],
      subtotalCents: 10_000,
      discountTotalCents: 0,
      vatTotalCents: 1_500,
      totalCents: 11_500,
      currency: 'ZAR',
      notes: null,
    };
    transaction.invoice.findFirst.mockResolvedValue(invoice);
    transaction.invoice.findFirstOrThrow.mockResolvedValue({
      ...invoice,
      status: InvoiceStatus.SENT,
    });

    await service.send(tenantId, actorId, invoiceId);

    expect(prisma.withTenant).toHaveBeenCalledWith(
      tenantId,
      expect.any(Function),
      { maxWait: 10_000, timeout: 60_000 },
    );
    expect(transaction.$queryRaw).toHaveBeenCalled();
    expect(invoiceEmail.sendInvoice).toHaveBeenCalledWith(
      'accounts@acme.test',
      'INV-000001',
      expect.objectContaining({ readable: true }),
    );
    expect(transaction.invoice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: invoiceId, tenantId, status: 'DRAFT' },
        data: expect.objectContaining({
          status: 'SENT',
          sentAt: expect.any(Date),
        }),
      }),
    );
    expect(transaction.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'invoice.sent',
          before: { status: 'DRAFT' },
          after: expect.objectContaining({
            status: 'SENT',
            recipient: 'accounts@acme.test',
          }),
        }),
      }),
    );
  });

  it('does not send or change status if the customer has no email', async () => {
    transaction.invoice.findFirst.mockResolvedValue({
      id: invoiceId,
      status: InvoiceStatus.DRAFT,
      customer: { email: null },
    });

    await expect(service.send(tenantId, actorId, invoiceId)).rejects.toThrow(
      BadRequestException,
    );
    expect(invoiceEmail.sendInvoice).not.toHaveBeenCalled();
    expect(transaction.invoice.updateMany).not.toHaveBeenCalled();
  });

  it('keeps a draft invoice unchanged when email delivery fails', async () => {
    transaction.invoice.findFirst.mockResolvedValue({
      id: invoiceId,
      invoiceNumber: 'INV-000001',
      status: InvoiceStatus.DRAFT,
      customer: { id: customerId, name: 'Acme', email: 'accounts@acme.test' },
      lines: [],
      issueDate: new Date('2026-11-30T00:00:00.000Z'),
      dueDate: new Date('2026-12-30T00:00:00.000Z'),
      subtotalCents: 10_000,
      discountTotalCents: 0,
      vatTotalCents: 1_500,
      totalCents: 11_500,
      currency: 'ZAR',
      notes: null,
    });
    invoiceEmail.sendInvoice.mockRejectedValue(new Error('SMTP unavailable'));

    await expect(service.send(tenantId, actorId, invoiceId)).rejects.toThrow(
      'SMTP unavailable',
    );
    expect(transaction.invoice.updateMany).not.toHaveBeenCalled();
    expect(transaction.auditLog.create).not.toHaveBeenCalled();
  });

  it('audits a void with its reason and does not delete invoice records', async () => {
    transaction.invoice.findFirst.mockResolvedValue({
      id: invoiceId,
      status: InvoiceStatus.SENT,
      dueDate: new Date('2026-12-01T00:00:00.000Z'),
    });
    transaction.invoice.findFirstOrThrow.mockResolvedValue({
      id: invoiceId,
      status: InvoiceStatus.VOID,
    });

    await service.transition(
      tenantId,
      actorId,
      invoiceId,
      'VOID',
      'Issued in error',
    );

    expect(transaction.invoice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: invoiceId, tenantId, status: InvoiceStatus.SENT },
        data: expect.objectContaining({ status: InvoiceStatus.VOID }),
      }),
    );
    expect(transaction.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'invoice.void',
          before: { status: InvoiceStatus.SENT },
          after: { status: InvoiceStatus.VOID, reason: 'Issued in error' },
        }),
      }),
    );
    expect(transaction.invoiceLine.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects a void without a reason', async () => {
    transaction.invoice.findFirst.mockResolvedValue({
      id: invoiceId,
      status: InvoiceStatus.SENT,
      dueDate: new Date('2026-12-01T00:00:00.000Z'),
    });

    await expect(
      service.transition(
        tenantId,
        actorId,
        invoiceId,
        InvoiceStatus.VOID,
        '   ',
      ),
    ).rejects.toThrow(
      'A reason is required when voiding an invoice.',
    );
    expect(transaction.invoice.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ['DRAFT', 'SENT'],
    ['DRAFT', 'VOID'],
    ['SENT', 'OVERDUE'],
    ['SENT', 'VOID'],
    ['OVERDUE', 'VOID'],
  ] as const)('allows valid transition %s -> %s', async (from, to) => {
    transaction.invoice.findFirst.mockResolvedValue({
      id: invoiceId,
      status: InvoiceStatus[from],
      dueDate:
        to === 'OVERDUE'
          ? new Date('2020-01-01T00:00:00.000Z')
          : new Date('2026-12-01T00:00:00.000Z'),
    });
    transaction.invoice.findFirstOrThrow.mockResolvedValue({
      id: invoiceId,
      status: InvoiceStatus[to],
    });

    await service.transition(
      tenantId,
      actorId,
      invoiceId,
      to,
      to === InvoiceStatus.VOID ? 'Lifecycle test void' : undefined,
    );

    expect(transaction.invoice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: invoiceId, tenantId, status: InvoiceStatus[from] },
        data: expect.objectContaining({ status: InvoiceStatus[to] }),
      }),
    );
    expect(transaction.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: `invoice.${to.toLowerCase()}`,
        }),
      }),
    );
  });

  it.each([
    ['PAID', 'VOID'],
    ['VOID', 'SENT'],
    ['DRAFT', 'OVERDUE'],
    ['PAID', 'SENT'],
  ] as const)('rejects invalid transition %s -> %s', async (from, to) => {
    transaction.invoice.findFirst.mockResolvedValue({
      id: invoiceId,
      status: InvoiceStatus[from],
      dueDate: new Date('2020-01-01T00:00:00.000Z'),
    });

    await expect(
      service.transition(
        tenantId,
        actorId,
        invoiceId,
        to,
        to === InvoiceStatus.VOID ? 'Lifecycle test void' : undefined,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(transaction.invoice.updateMany).not.toHaveBeenCalled();
  });
});
