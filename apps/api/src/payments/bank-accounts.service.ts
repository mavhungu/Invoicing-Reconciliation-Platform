import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBankAccountDto } from './dto/create-bank-account.dto';

@Injectable()
export class BankAccountsService {
  constructor(private readonly prisma: PrismaService) {}

  list(tenantId: string) {
    return this.prisma.withTenant(tenantId, (transaction) =>
      transaction.bankAccount.findMany({
        where: { tenantId, archivedAt: null },
        orderBy: { name: 'asc' },
      }),
    );
  }

  create(tenantId: string, actorId: string, dto: CreateBankAccountDto) {
    return this.prisma.withTenant(tenantId, async (transaction) => {
      const account = await transaction.bankAccount.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          institution: dto.institution?.trim() || null,
          accountNumberLast4: dto.accountNumberLast4 || null,
          currency: dto.currency,
        },
      });
      await transaction.auditLog.create({
        data: {
          tenantId,
          actorId,
          action: 'bank_account.create',
          entityType: 'BankAccount',
          entityId: account.id,
          after: { name: account.name, institution: account.institution },
        },
      });
      return account;
    });
  }

  archive(tenantId: string, actorId: string, accountId: string) {
    return this.prisma.withTenant(tenantId, async (transaction) => {
      const account = await transaction.bankAccount.findFirst({
        where: { id: accountId, tenantId, archivedAt: null },
      });
      if (!account) {
        throw new NotFoundException('Bank account not found.');
      }
      const updated = await transaction.bankAccount.update({
        where: { tenantId_id: { tenantId, id: accountId } },
        data: { archivedAt: new Date() },
      });
      await transaction.auditLog.create({
        data: {
          tenantId,
          actorId,
          action: 'bank_account.archive',
          entityType: 'BankAccount',
          entityId: accountId,
          before: { archivedAt: null },
          after: { archivedAt: updated.archivedAt },
        },
      });
      return updated;
    });
  }
}
