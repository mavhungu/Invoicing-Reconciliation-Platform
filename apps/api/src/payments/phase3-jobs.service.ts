import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import {
  calculateInvoiceTotals,
  calculateNextRecurringDate,
} from '@invoice-reconciliation-platform/shared';
import { Prisma } from '../generated/prisma/client';
import { RecurringFrequency } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { InvoiceEmailService } from '../invoices/invoice-email.service';

interface RedisConnection {
  host: string;
  port: number;
  password?: string;
  username?: string;
  tls?: Record<string, never>;
}

function redisConnection(): RedisConnection {
  const url = new URL(process.env.REDIS_URL || 'redis://127.0.0.1:6379');
  return {
    host: url.hostname,
    port: Number(url.port || '6379'),
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
  };
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

@Injectable()
export class Phase3JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Phase3JobsService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly invoiceEmail: InvoiceEmailService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!process.env.REDIS_URL) {
      this.logger.warn(
        'REDIS_URL is not configured; Phase 3 background jobs are disabled.',
      );
      return;
    }

    const connection = redisConnection();
    this.queue = new Queue('phase3-automation', {
      connection,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: 100,
        removeOnFail: false,
      },
    });
    await this.queue.upsertJobScheduler(
      'scan-recurring-invoices',
      { every: 60_000 },
      { name: 'scan-recurring-invoices', data: {} },
    );
    await this.queue.upsertJobScheduler(
      'scan-overdue-invoices',
      { every: 60_000 },
      { name: 'scan-overdue-invoices', data: {} },
    );

    this.worker = new Worker(
      'phase3-automation',
      async (job) => {
        if (job.name === 'scan-recurring-invoices') {
          await this.generateRecurringInvoices();
        } else if (job.name === 'scan-overdue-invoices') {
          await this.detectOverdueAndRemind();
        }
      },
      { connection },
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  private async generateRecurringInvoices(): Promise<void> {
    const now = new Date();
    const dueTemplates = await this.prisma.recurringInvoice.findMany({
      where: {
        status: 'ACTIVE',
        nextRunAt: { lte: now },
        OR: [{ endAt: null }, { endAt: { gte: now } }],
      },
      select: { tenantId: true },
      distinct: ['tenantId'],
    });

    for (const tenant of dueTemplates) {
      await this.prisma.withTenant(tenant.tenantId, async (transaction) => {
        const templates = await transaction.recurringInvoice.findMany({
          where: {
            tenantId: tenant.tenantId,
            status: 'ACTIVE',
            nextRunAt: { lte: now },
            OR: [{ endAt: null }, { endAt: { gte: now } }],
          },
        });
        for (const template of templates) {
          await this.generateOneRecurringInvoice(
            transaction,
            tenant.tenantId,
            template,
            now,
          );
        }
      });
    }
  }

  private async generateOneRecurringInvoice(
    transaction: Prisma.TransactionClient,
    tenantId: string,
    template: {
      id: string;
      customerId: string;
      name: string;
      currency: string;
      dueDays: number;
      frequency: RecurringFrequency;
      templateLines: Prisma.JsonValue;
      notes: string | null;
      nextRunAt: Date;
      endAt: Date | null;
    },
    now: Date,
  ): Promise<void> {
    const periodKey = template.nextRunAt.toISOString();
    const existing = await transaction.recurringInvoiceRun.findUnique({
      where: {
        tenantId_recurringInvoiceId_periodKey: {
          tenantId,
          recurringInvoiceId: template.id,
          periodKey,
        },
      },
    });
    if (existing) {
      return;
    }

    const lineValues = Array.isArray(template.templateLines)
      ? template.templateLines
      : [];
    const lines = lineValues.map((value) => {
      const line = value as Record<string, unknown>;
      return {
        quantityMilli: Number(line.quantityMilli),
        unitPriceCents: Number(line.unitPriceCents),
        discountCents: Number(line.discountCents ?? 0),
        vatRateBasisPoints: Number(line.vatRateBasisPoints),
      };
    });
    const totals = calculateInvoiceTotals(lines);
    const counter = await transaction.invoiceCounter.upsert({
      where: { tenantId },
      create: { tenantId, lastNumber: 1, updatedAt: now },
      update: { lastNumber: { increment: 1 }, updatedAt: now },
      select: { lastNumber: true },
    });
    const invoiceNumber = `INV-${counter.lastNumber.toString().padStart(6, '0')}`;
    const dueDate = new Date(template.nextRunAt);
    dueDate.setUTCDate(dueDate.getUTCDate() + template.dueDays);

    const invoice = await transaction.invoice.create({
      data: {
        tenantId,
        customerId: template.customerId,
        invoiceNumber,
        currency: template.currency,
        issueDate: template.nextRunAt,
        dueDate,
        notes: template.notes,
        subtotalCents: totals.subtotalCents,
        discountTotalCents: totals.discountTotalCents,
        vatTotalCents: totals.vatTotalCents,
        totalCents: totals.totalCents,
        outstandingCents: totals.totalCents,
        status: 'DRAFT',
      },
    });
    await transaction.invoiceLine.createMany({
      data: lines.map((line, position) => {
        const calculated = totals.lines[position];
        return {
          tenantId,
          invoiceId: invoice.id,
          description:
            typeof lineValues[position] === 'object'
              ? String(
                  (lineValues[position] as Record<string, unknown>).description ||
                    template.name,
                )
              : template.name,
          quantityMilli: line.quantityMilli,
          unitPriceCents: line.unitPriceCents,
          discountCents: line.discountCents,
          vatRateBasisPoints: line.vatRateBasisPoints,
          subtotalCents: calculated.subtotalCents,
          vatCents: calculated.vatCents,
          totalCents: calculated.totalCents,
          position,
        };
      }),
    });
    await transaction.recurringInvoiceRun.create({
      data: {
        tenantId,
        recurringInvoiceId: template.id,
        periodKey,
        invoiceId: invoice.id,
      },
    });
    const nextRunAt = calculateNextRecurringDate(
      template.nextRunAt,
      template.frequency,
    );
    await transaction.recurringInvoice.update({
      where: { tenantId_id: { tenantId, id: template.id } },
      data: {
        lastRunAt: now,
        nextRunAt,
        ...(template.endAt && nextRunAt > template.endAt
          ? { status: 'COMPLETED' }
          : {}),
      },
    });
  }

  private async detectOverdueAndRemind(): Promise<void> {
    const tenants = await this.prisma.tenant.findMany({
      select: { id: true, reminderDays: true },
    });
    const today = dateOnly(new Date());

    for (const tenant of tenants) {
      await this.prisma.withTenant(tenant.id, async (transaction) => {
        const invoices = await transaction.invoice.findMany({
          where: {
            tenantId: tenant.id,
            status: { in: ['SENT', 'PARTIALLY_PAID', 'OVERDUE'] },
            outstandingCents: { gt: 0 },
            dueDate: { lt: new Date(`${today}T00:00:00.000Z`) },
            voidedAt: null,
          },
          include: {
            customer: { select: { email: true, name: true } },
          },
        });

        for (const invoice of invoices) {
          await transaction.invoice.updateMany({
            where: { id: invoice.id, tenantId: tenant.id },
            data: { status: 'OVERDUE' },
          });

          for (const days of tenant.reminderDays) {
            const dueDate = dateOnly(invoice.dueDate);
            const due = new Date(`${dueDate}T00:00:00.000Z`);
            const reminderDate = new Date(due);
            reminderDate.setUTCDate(reminderDate.getUTCDate() - days);
            const scheduleKey = `overdue:${days}:${dateOnly(reminderDate)}`;
            if (dateOnly(reminderDate) > today) {
              continue;
            }
            const existing = await transaction.reminderLog.findUnique({
              where: {
                tenantId_invoiceId_scheduleKey: {
                  tenantId: tenant.id,
                  invoiceId: invoice.id,
                  scheduleKey,
                },
              },
            });
            if (existing || !invoice.customer.email) {
              continue;
            }
            await this.invoiceEmail.sendReminder(
              invoice.customer.email,
              invoice.invoiceNumber,
              invoice.outstandingCents,
            );
            await transaction.reminderLog.create({
              data: {
                tenantId: tenant.id,
                invoiceId: invoice.id,
                scheduleKey,
              },
            });
          }
        }
      });
    }
  }
}
