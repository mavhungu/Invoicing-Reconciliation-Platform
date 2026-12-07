import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from './payments.service';

describe('PaymentsService', () => {
  const tenantId = 'c0a80101-0000-4000-8000-000000000001';
  const actorId = 'c0a80101-0000-4000-8000-000000000002';
  const invoiceId = 'c0a80101-0000-4000-8000-000000000003';
  let prisma: { withTenant: jest.Mock };
  let service: PaymentsService;

  beforeEach(() => {
    prisma = {
      withTenant: jest.fn((_tenantId, callback) => callback({})),
    };
    service = new PaymentsService(prisma as unknown as PrismaService);
  });

  it('rejects allocations exceeding the payment amount', async () => {
    expect(() =>
      service.create(tenantId, actorId, {
        paymentDate: '2026-12-07',
        currency: 'ZAR',
        amountCents: 10_000,
        allocations: [{ invoiceId, amountCents: 10_001 }],
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects duplicate allocations for the same invoice', async () => {
    expect(() =>
      service.create(tenantId, actorId, {
        paymentDate: '2026-12-07',
        currency: 'ZAR',
        amountCents: 20_000,
        allocations: [
          { invoiceId, amountCents: 5_000 },
          { invoiceId, amountCents: 5_000 },
        ],
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects a second reversal', async () => {
    const transaction = {
      payment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'c0a80101-0000-4000-8000-000000000004',
          status: 'REVERSED',
          allocations: [],
        }),
      },
    };
    prisma.withTenant.mockImplementation((_tenantId, callback) =>
      callback(transaction),
    );

    await expect(
      service.reverse(
        tenantId,
        actorId,
        'c0a80101-0000-4000-8000-000000000004',
        'Duplicate reversal',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
