import { PrismaService } from '../prisma/prisma.service';
import { CustomersService } from './customers.service';

describe('CustomersService', () => {
  const tenantId = 'c0a80101-0000-4000-8000-000000000001';
  let prisma: { withTenant: jest.Mock };
  let transaction: { customer: { findMany: jest.Mock } };
  let service: CustomersService;

  beforeEach(() => {
    transaction = {
      customer: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'customer-1',
            name: 'Current and overdue',
            invoices: [
              {
                status: 'SENT',
                dueDate: new Date('2026-11-01T00:00:00.000Z'),
                currency: 'ZAR',
                outstandingCents: 12_500,
              },
              {
                status: 'DRAFT',
                dueDate: new Date('2026-11-20T00:00:00.000Z'),
                currency: 'USD',
                outstandingCents: 7_500,
              },
              {
                status: 'PAID',
                dueDate: new Date('2026-10-01T00:00:00.000Z'),
                currency: 'ZAR',
                outstandingCents: 0,
              },
              {
                status: 'OVERDUE',
                dueDate: new Date('2026-11-01T00:00:00.000Z'),
                currency: 'EUR',
                outstandingCents: 0,
              },
              {
                status: 'VOID',
                dueDate: new Date('2026-10-01T00:00:00.000Z'),
                currency: 'USD',
                outstandingCents: 20_000,
              },
            ],
          },
          {
            id: 'customer-2',
            name: 'No open invoices',
            invoices: [],
          },
        ]),
      },
    };
    prisma = {
      withTenant: jest.fn((_tenantId, callback) => callback(transaction)),
    };
    service = new CustomersService(prisma as unknown as PrismaService);
  });

  it('returns outstanding invoice summaries without counting paid or void invoices', async () => {
    const today = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Africa/Johannesburg',
    }).format(new Date());
    const todayUtc = Date.parse(`${today}T00:00:00.000Z`);
    const daysOverdue = Math.max(
      0,
      Math.floor(
        (todayUtc - Date.parse('2026-11-01T00:00:00.000Z')) / 86_400_000,
      ),
    );

    const customers = await service.list(tenantId);

    expect(prisma.withTenant).toHaveBeenCalledWith(
      tenantId,
      expect.any(Function),
    );
    expect(customers).toEqual([
      expect.objectContaining({
        id: 'customer-1',
        openInvoiceCount: 2,
        outstandingByCurrency: [
          { currency: 'USD', cents: 7_500 },
          { currency: 'ZAR', cents: 12_500 },
        ],
        overdueDays: daysOverdue,
      }),
      expect.objectContaining({
        id: 'customer-2',
        openInvoiceCount: 0,
        outstandingByCurrency: [],
        overdueDays: 0,
      }),
    ]);
  });
});
