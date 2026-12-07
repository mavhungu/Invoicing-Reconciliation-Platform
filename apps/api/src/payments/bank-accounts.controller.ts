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
import { CreateBankAccountDto } from './dto/create-bank-account.dto';
import { BankAccountsService } from './bank-accounts.service';

@Controller('bank-accounts')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BankAccountsController {
  constructor(private readonly accounts: BankAccountsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedRequestUser) {
    return this.accounts.list(user.tenantId);
  }

  @Post()
  @Roles(AccountRole.owner, AccountRole.accountant)
  create(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body() dto: CreateBankAccountDto,
  ) {
    return this.accounts.create(user.tenantId, user.sub, dto);
  }

  @Patch(':id/archive')
  @Roles(AccountRole.owner, AccountRole.accountant)
  archive(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accounts.archive(user.tenantId, user.sub, id);
  }
}
