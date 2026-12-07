import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { calculateInvoiceTotals } from '@invoice-reconciliation-platform/shared';
import { RecurringInvoiceStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRecurringInvoiceDto } from './dto/create-recurring-invoice.dto';

@Injectable()
export class RecurringInvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  list(tenantId: string) {
    return this.prisma.withTenant(tenantId, (transaction) =>
      transaction.recurringInvoice.findMany({
        where: { tenantId },
        include: { customer: { select: { id: true, name: true } }, runs: true },
        orderBy: { nextRunAt: 'asc' },
      }),
    );
  }

  create(tenantId: string, actorId: string, dto: CreateRecurringInvoiceDto) {
    const totals = calculateInvoiceTotals(
      dto.lines.map((line) => ({
        quantityMilli: line.quantityMilli,
        unitPriceCents: line.unitPriceCents,
        discountCents: line.discountCents ?? 0,
        vatRateBasisPoints: line.vatRateBasisPoints,
      })),
    );
    if (!totals.totalCents) {
      throw new BadRequestException('A recurring invoice must have a positive or negative total.');
    }

    return this.prisma.withTenant(tenantId, async (transaction) => {
      const customer = await transaction.customer.findFirst({
        where: { id: dto.customerId, tenantId, archivedAt: null },
        select: { id: true },
      });
      if (!customer) {
        throw new NotFoundException('Customer not found or archived.');
      }
      const recurring = await transaction.recurringInvoice.create({
        data: {
          tenantId,
          customerId: customer.id,
          name: dto.name.trim(),
          currency: dto.currency,
          dueDays: dto.dueDays,
          frequency: dto.frequency,
          status: 'ACTIVE',
          templateLines: dto.lines.map((line) => ({
            description: line.description,
            quantityMilli: line.quantityMilli,
            unitPriceCents: line.unitPriceCents,
            discountCents: line.discountCents ?? 0,
            vatRateBasisPoints: line.vatRateBasisPoints,
          })),
          notes: dto.notes?.trim() || null,
          nextRunAt: new Date(dto.nextRunAt),
          endAt: dto.endAt ? new Date(dto.endAt) : null,
        },
      });
      await transaction.auditLog.create({
        data: {
          tenantId,
          actorId,
          action: 'recurring_invoice.create',
          entityType: 'RecurringInvoice',
          entityId: recurring.id,
          after: {
            name: recurring.name,
            frequency: recurring.frequency,
            nextRunAt: recurring.nextRunAt,
          },
        },
      });
      return recurring;
    });
  }

  updateStatus(
    tenantId: string,
    actorId: string,
    recurringId: string,
    status: 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED',
  ) {
    return this.prisma.withTenant(tenantId, async (transaction) => {
      const recurring = await transaction.recurringInvoice.findFirst({
        where: { id: recurringId, tenantId },
      });
      if (!recurring) {
        throw new NotFoundException('Recurring invoice not found.');
      }
      const updated = await transaction.recurringInvoice.update({
        where: { tenantId_id: { tenantId, id: recurringId } },
        data: { status: status as RecurringInvoiceStatus },
      });
      await transaction.auditLog.create({
        data: {
          tenantId,
          actorId,
          action: 'recurring_invoice.status_change',
          entityType: 'RecurringInvoice',
          entityId: recurringId,
          before: { status: recurring.status },
          after: { status },
        },
      });
      return updated;
    });
  }
}
