import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AccountRole } from '../generated/prisma/enums';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { ReversePaymentDto } from './dto/reverse-payment.dto';
import { PaymentsService } from './payments.service';

@Controller('payments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedRequestUser) {
    return this.payments.list(user.tenantId);
  }

  @Get(':id')
  get(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) paymentId: string,
  ) {
    return this.payments.get(user.tenantId, paymentId);
  }

  @Post()
  @Roles(AccountRole.owner, AccountRole.accountant)
  create(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body() dto: CreatePaymentDto,
  ) {
    return this.payments.create(user.tenantId, user.sub, dto);
  }

  @Post(':id/reverse')
  @Roles(AccountRole.owner, AccountRole.accountant)
  reverse(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) paymentId: string,
    @Body() dto: ReversePaymentDto,
  ) {
    return this.payments.reverse(
      user.tenantId,
      user.sub,
      paymentId,
      dto.reason,
    );
  }
}
