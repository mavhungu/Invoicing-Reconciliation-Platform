import { randomUUID } from 'node:crypto';
import { InvoiceEmailService } from './invoice-email.service';
import { PrismaService } from '../prisma/prisma.service';
import { InvoicesService } from './invoices.service';

const runDatabaseTests = process.env.RUN_PHASE2_DB_TESTS === 'true';
const databaseSuite = runDatabaseTests ? describe : describe.skip;

databaseSuite('InvoicesService PostgreSQL integration', () => {
  let prisma: PrismaService;
  let service: InvoicesService;
  let tenantId: string;
  let actorId: string;
  let customerId: string;

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('DATABASE_URL is required for Phase 2 database tests.');
    }

    const databaseName = decodeURIComponent(
      new URL(databaseUrl).pathname.slice(1),
    );
    if (process.env.CI !== 'true' && !databaseName.endsWith('_test')) {
      throw new Error(
        'Use a dedicated database whose name ends in _test for Phase 2 database tests.',
      );
    }

    prisma = new PrismaService();
    await prisma.$connect();
    const tenant = await prisma.tenant.create({
      data: { name: `Phase 2 concurrency test ${randomUUID()}` },
      select: { id: true },
    });
    tenantId = tenant.id;
    const actor = await prisma.user.create({
      data: {
        email: `phase2-${randomUUID()}@example.test`,
        displayName: 'Phase 2 integration test',
      },
      select: { id: true },
    });
    actorId = actor.id;
    const customer = await prisma.withTenant(tenantId, (transaction) =>
      transaction.customer.create({
        data: { tenantId, name: 'Concurrency test customer' },
        select: { id: true },
      }),
    );
    customerId = customer.id;
    service = new InvoicesService(prisma, new InvoiceEmailService());
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it('allocates unique consecutive invoice numbers under concurrent creation', async () => {
    const count = 12;
    const invoices = await Promise.all(
      Array.from({ length: count }, () =>
        service.create(tenantId, actorId, {
          customerId,
          currency: 'ZAR',
          dueDate: '2026-12-31',
          lines: [
            {
              description: 'Concurrency test item',
              quantityMilli: 1_000,
              unitPriceCents: 1_000,
              discountCents: 0,
              vatRateBasisPoints: 0,
            },
          ],
        }),
      ),
    );

    const sequence = invoices
      .map((invoice) => Number(invoice.invoiceNumber.slice('INV-'.length)))
      .sort((left, right) => left - right);
    expect(sequence).toEqual(
      Array.from({ length: count }, (_, index) => index + 1),
    );
  });
});
