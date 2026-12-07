import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import {
  InvoiceStatus,
  PaymentStatus,
} from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePaymentDto } from './dto/create-payment.dto';

const paymentInclude = {
  allocations: {
    where: { reversedAt: null },
    select: {
      id: true,
      invoiceId: true,
      amountCents: true,
      createdAt: true,
    },
  },
};

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  list(tenantId: string) {
    return this.prisma.withTenant(tenantId, (transaction) =>
      transaction.payment.findMany({
        where: { tenantId },
        include: paymentInclude,
        orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
      }),
    );
  }

  async get(tenantId: string, paymentId: string) {
    const payment = await this.prisma.withTenant(tenantId, (transaction) =>
      transaction.payment.findFirst({
        where: { id: paymentId, tenantId },
        include: paymentInclude,
      }),
    );
    if (!payment) {
      throw new NotFoundException('Payment not found.');
    }
    return payment;
  }

  create(tenantId: string, actorId: string, dto: CreatePaymentDto) {
    const allocatedTotal = dto.allocations.reduce(
      (sum, allocation) => sum + allocation.amountCents,
      0,
    );
    if (allocatedTotal > dto.amountCents) {
      throw new BadRequestException(
        'The allocation total cannot exceed the payment amount.',
      );
    }
    if (new Set(dto.allocations.map((allocation) => allocation.invoiceId)).size !== dto.allocations.length) {
      throw new BadRequestException(
        'Each invoice can appear only once in a payment allocation.',
      );
    }

    return this.prisma.withTenant(
      tenantId,
      async (transaction) => {
        if (dto.customerId) {
          const customer = await transaction.customer.findFirst({
            where: { id: dto.customerId, tenantId, archivedAt: null },
            select: { id: true },
          });
          if (!customer) {
            throw new NotFoundException('Customer not found or archived.');
          }
        }

        const paymentDate = new Date(
          `${dto.paymentDate.slice(0, 10)}T00:00:00.000Z`,
        );
        const payment = await transaction.payment.create({
          data: {
            tenantId,
            customerId: dto.customerId ?? null,
            amountCents: dto.amountCents,
            currency: dto.currency,
            paymentDate,
            reference: dto.reference?.trim() || null,
            notes: dto.notes?.trim() || null,
            source: 'MANUAL',
            status: 'ACTIVE',
          },
        });

        for (const allocation of dto.allocations) {
          const invoice = await transaction.invoice.findFirst({
            where: { id: allocation.invoiceId, tenantId },
            select: {
              id: true,
              customerId: true,
              currency: true,
              status: true,
              dueDate: true,
              totalCents: true,
              outstandingCents: true,
            },
          });
          if (!invoice) {
            throw new NotFoundException('Invoice not found.');
          }
          if (
            invoice.status === InvoiceStatus.DRAFT ||
            invoice.status === InvoiceStatus.VOID
          ) {
            throw new BadRequestException(
              'Payments cannot be allocated to draft or void invoices.',
            );
          }
          if (invoice.currency !== dto.currency) {
            throw new BadRequestException(
              'Payment and invoice currencies must match.',
            );
          }
          if (
            dto.customerId &&
            invoice.customerId !== dto.customerId
          ) {
            throw new BadRequestException(
              'All allocations must belong to the selected customer.',
            );
          }
          if (allocation.amountCents > invoice.outstandingCents) {
            throw new BadRequestException(
              'An allocation cannot exceed the invoice outstanding amount.',
            );
          }

          await transaction.paymentAllocation.create({
            data: {
              tenantId,
              paymentId: payment.id,
              invoiceId: invoice.id,
              amountCents: allocation.amountCents,
            },
          });
          await this.recalculateInvoiceStatus(
            transaction,
            tenantId,
            invoice.id,
          );
        }

        await transaction.auditLog.create({
          data: {
            tenantId,
            actorId,
            action: 'payment.create',
            entityType: 'Payment',
            entityId: payment.id,
            after: {
              amountCents: payment.amountCents,
              currency: payment.currency,
              allocatedCents: allocatedTotal,
              allocationCount: dto.allocations.length,
            },
          },
        });

        return transaction.payment.findFirstOrThrow({
          where: { id: payment.id, tenantId },
          include: paymentInclude,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  reverse(
    tenantId: string,
    actorId: string,
    paymentId: string,
    reason?: string,
  ) {
    return this.prisma.withTenant(
      tenantId,
      async (transaction) => {
        const payment = await transaction.payment.findFirst({
          where: { id: paymentId, tenantId },
          include: {
            allocations: {
              where: { reversedAt: null },
              select: { id: true, invoiceId: true, amountCents: true },
            },
          },
        });
        if (!payment) {
          throw new NotFoundException('Payment not found.');
        }
        if (payment.status === PaymentStatus.REVERSED) {
          throw new BadRequestException('Payment has already been reversed.');
        }
        if (!reason?.trim()) {
          throw new BadRequestException('A reversal reason is required.');
        }

        const now = new Date();
        await transaction.paymentAllocation.updateMany({
          where: { tenantId, paymentId, reversedAt: null },
          data: {
            reversedAt: now,
            reversalReason: reason.trim(),
          },
        });
        await transaction.payment.update({
          where: { tenantId_id: { tenantId, id: paymentId } },
          data: {
            status: PaymentStatus.REVERSED,
            reversedAt: now,
            reversalReason: reason.trim(),
          },
        });

        for (const allocation of payment.allocations) {
          await this.recalculateInvoiceStatus(
            transaction,
            tenantId,
            allocation.invoiceId,
          );
        }

        await transaction.auditLog.create({
          data: {
            tenantId,
            actorId,
            action: 'payment.reverse',
            entityType: 'Payment',
            entityId: payment.id,
            before: { status: payment.status },
            after: {
              status: PaymentStatus.REVERSED,
              reason: reason.trim(),
              allocationCount: payment.allocations.length,
            },
          },
        });

        return transaction.payment.findFirstOrThrow({
          where: { id: paymentId, tenantId },
          include: paymentInclude,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private async recalculateInvoiceStatus(
    transaction: Prisma.TransactionClient,
    tenantId: string,
    invoiceId: string,
  ): Promise<void> {
    const invoice = await transaction.invoice.findFirst({
      where: { id: invoiceId, tenantId },
      select: {
        id: true,
        totalCents: true,
        outstandingCents: true,
        dueDate: true,
        status: true,
      },
    });
    if (!invoice || invoice.status === InvoiceStatus.DRAFT ||
      invoice.status === InvoiceStatus.VOID) {
      return;
    }

    const allocated = await transaction.paymentAllocation.aggregate({
      where: {
        tenantId,
        invoiceId,
        reversedAt: null,
        payment: { status: 'ACTIVE' },
      },
      _sum: { amountCents: true },
    });
    const activeAllocatedCents = allocated._sum.amountCents ?? 0;
    const outstandingCents = Math.max(
      0,
      invoice.totalCents - activeAllocatedCents,
    );

    let status: InvoiceStatus;
    if (outstandingCents === 0) {
      status = InvoiceStatus.PAID;
    } else if (activeAllocatedCents > 0) {
      status = InvoiceStatus.PARTIALLY_PAID;
    } else if (dateOnly(invoice.dueDate) < dateOnly(new Date())) {
      status = InvoiceStatus.OVERDUE;
    } else {
      status = InvoiceStatus.SENT;
    }

    await transaction.invoice.update({
      where: { tenantId_id: { tenantId, id: invoiceId } },
      data: { outstandingCents, status },
    });
  }
}
