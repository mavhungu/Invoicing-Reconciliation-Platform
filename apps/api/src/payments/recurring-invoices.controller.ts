import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AccountRole } from '../generated/prisma/enums';
import { CreateRecurringInvoiceDto } from './dto/create-recurring-invoice.dto';
import { RecurringInvoicesService } from './recurring-invoices.service';

@Controller('recurring-invoices')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RecurringInvoicesController {
  constructor(private readonly recurring: RecurringInvoicesService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedRequestUser) {
    return this.recurring.list(user.tenantId);
  }

  @Post()
  @Roles(AccountRole.owner, AccountRole.accountant)
  create(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body() dto: CreateRecurringInvoiceDto,
  ) {
    return this.recurring.create(user.tenantId, user.sub, dto);
  }

  @Patch(':id/status')
  @Roles(AccountRole.owner, AccountRole.accountant)
  updateStatus(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED',
  ) {
    return this.recurring.updateStatus(user.tenantId, user.sub, id, status);
  }
}
