import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

function toJsonObject(value: object): Prisma.InputJsonObject {
  const parsed: unknown = JSON.parse(JSON.stringify(value));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new TypeError('Expected a JSON object for customer billing address.');
  }
  return parsed as Prisma.InputJsonObject;
}

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  list(tenantId: string, search?: string) {
    return this.prisma.withTenant(tenantId, async (transaction) => {
      const customers = await transaction.customer.findMany({
        where: {
          tenantId,
          archivedAt: null,
          ...(search
            ? {
                OR: [
                  { name: { contains: search, mode: 'insensitive' } },
                  { email: { contains: search, mode: 'insensitive' } },
                  { payerNames: { has: search } },
                ],
              }
            : {}),
        },
        include: {
          invoices: {
            select: {
              status: true,
              dueDate: true,
              currency: true,
              outstandingCents: true,
            },
          },
        },
        orderBy: { name: 'asc' },
      });
      const todayParts = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Africa/Johannesburg',
      }).formatToParts(new Date());
      const todayDate = [
        todayParts.find((part) => part.type === 'year')?.value,
        todayParts.find((part) => part.type === 'month')?.value,
        todayParts.find((part) => part.type === 'day')?.value,
      ].join('-');
      const todayUtc = Date.parse(`${todayDate}T00:00:00.000Z`);

      return customers.map(({ invoices, ...customer }) => {
        const openInvoices = invoices.filter(
          (invoice) => invoice.status !== 'VOID' && invoice.outstandingCents > 0,
        );
        const overdueDays = Math.max(
          0,
          ...openInvoices.map((invoice) => {
            const dueDate = invoice.dueDate.toISOString().slice(0, 10);
            return Math.max(
              0,
              Math.floor(
                (todayUtc - Date.parse(`${dueDate}T00:00:00.000Z`)) /
                  86_400_000,
              ),
            );
          }),
        );
        const outstandingByCurrency = openInvoices.reduce<Record<string, number>>(
          (totals, invoice) => {
            totals[invoice.currency] =
              (totals[invoice.currency] ?? 0) + invoice.outstandingCents;
            return totals;
          },
          {},
        );

        return {
          ...customer,
          openInvoiceCount: openInvoices.length,
          outstandingByCurrency: Object.entries(outstandingByCurrency)
            .sort(([currencyA], [currencyB]) =>
              currencyA.localeCompare(currencyB),
            )
            .map(([currency, cents]) => ({ currency, cents })),
          overdueDays,
        };
      });
    });
  }

  create(tenantId: string, actorId: string, dto: CreateCustomerDto) {
    return this.prisma.withTenant(tenantId, async (transaction) => {
      const customer = await transaction.customer.create({
        data: {
          tenantId,
          name: dto.name,
          email: dto.email,
          phone: dto.phone,
          taxNumber: dto.taxNumber,
          billingAddress: dto.billingAddress
            ? toJsonObject(dto.billingAddress)
            : undefined,
          payerNames: dto.payerNames ?? [],
          notes: dto.notes,
        },
      });

      await transaction.auditLog.create({
        data: {
          tenantId,
          actorId,
          action: 'customer.create',
          entityType: 'Customer',
          entityId: customer.id,
          after: { name: customer.name, email: customer.email },
        },
      });

      return customer;
    });
  }

  async update(
    tenantId: string,
    actorId: string,
    customerId: string,
    dto: UpdateCustomerDto,
  ) {
    return this.prisma.withTenant(tenantId, async (transaction) => {
      const current = await transaction.customer.findFirst({
        where: { id: customerId, tenantId, archivedAt: null },
      });
      if (!current) {
        throw new NotFoundException('Customer not found.');
      }

      const customer = await transaction.customer.update({
        where: { id: customerId },
        data: {
          name: dto.name,
          email: dto.email,
          phone: dto.phone,
          taxNumber: dto.taxNumber,
          billingAddress:
            dto.billingAddress === null
              ? Prisma.DbNull
              : dto.billingAddress
                ? toJsonObject(dto.billingAddress)
                : undefined,
          payerNames: dto.payerNames,
          notes: dto.notes,
        },
      });
      await transaction.auditLog.create({
        data: {
          tenantId,
          actorId,
          action: 'customer.update',
          entityType: 'Customer',
          entityId: customerId,
          before: {
            name: current.name,
            email: current.email,
            phone: current.phone,
            taxNumber: current.taxNumber,
          },
          after: {
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
            taxNumber: customer.taxNumber,
          },
        },
      });
      return customer;
    });
  }

  async archive(tenantId: string, actorId: string, customerId: string) {
    return this.prisma.withTenant(tenantId, async (transaction) => {
      const current = await transaction.customer.findFirst({
        where: { id: customerId, tenantId, archivedAt: null },
      });
      if (!current) {
        throw new NotFoundException('Customer not found.');
      }

      const hasDraftInvoices = await transaction.invoice.count({
        where: { tenantId, customerId, status: 'DRAFT' },
      });
      if (hasDraftInvoices > 0) {
        throw new ConflictException(
          'A customer with draft invoices cannot be archived.',
        );
      }

      const archivedAt = new Date();
      const customer = await transaction.customer.update({
        where: { id: customerId },
        data: { archivedAt },
      });
      await transaction.auditLog.create({
        data: {
          tenantId,
          actorId,
          action: 'customer.archive',
          entityType: 'Customer',
          entityId: customerId,
          before: { archivedAt: current.archivedAt },
          after: { archivedAt },
        },
      });
      return customer;
    });
  }
}
