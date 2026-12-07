import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { RecurringInvoicesController } from './recurring-invoices.controller';
import { RecurringInvoicesService } from './recurring-invoices.service';
import { BankAccountsController } from './bank-accounts.controller';
import { BankAccountsService } from './bank-accounts.service';
import { Phase3JobsService } from './phase3-jobs.service';
import { InvoicesModule } from '../invoices/invoices.module';

@Module({
  imports: [AuthModule, InvoicesModule],
  controllers: [
    PaymentsController,
    RecurringInvoicesController,
    BankAccountsController,
  ],
  providers: [
    PaymentsService,
    RecurringInvoicesService,
    BankAccountsService,
    Phase3JobsService,
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
