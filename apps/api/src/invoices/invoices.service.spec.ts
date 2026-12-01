import { BadRequestException } from '@nestjs/common';
import { InvoiceStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { InvoicesService } from './invoices.service';

describe('InvoicesService', () => {
  const tenantId = 'c0a80101-0000-4000-8000-000000000001';
  const actorId = 'c0a80101-0000-4000-8000-000000000002';
  const customerId = 'c0a80101-0000-4000-8000-000000000003';
  const invoiceId = 'c0a80101-0000-4000-8000-000000000004';
  let prisma: { withTenant: jest.Mock };
  let transaction: {
    customer: { findFirst: jest.Mock };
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
  let service: InvoicesService;

  beforeEach(() => {
    transaction = {
      customer: {
        findFirst: jest.fn().mockResolvedValue({ id: customerId, name: 'Acme' }),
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
    service = new InvoicesService(prisma as unknown as PrismaService);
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
});
