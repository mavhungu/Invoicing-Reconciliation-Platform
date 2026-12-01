import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AccountRole } from '../generated/prisma/enums';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { VoidInvoiceDto } from './dto/void-invoice.dto';
import { InvoicesService } from './invoices.service';

@Controller('invoices')
@UseGuards(JwtAuthGuard, RolesGuard)
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Query('status') status?: string,
  ) {
    return this.invoices.list(user.tenantId, status);
  }

  @Get(':id')
  get(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) invoiceId: string,
  ) {
    return this.invoices.get(user.tenantId, invoiceId);
  }

  @Post()
  @Roles(AccountRole.owner, AccountRole.accountant)
  create(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.invoices.create(user.tenantId, user.sub, dto);
  }

  @Patch(':id')
  @Roles(AccountRole.owner, AccountRole.accountant)
  update(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) invoiceId: string,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.invoices.update(user.tenantId, user.sub, invoiceId, dto);
  }

  @Post(':id/send')
  @Roles(AccountRole.owner, AccountRole.accountant)
  send(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) invoiceId: string,
  ) {
    return this.invoices.transition(
      user.tenantId,
      user.sub,
      invoiceId,
      'SENT',
    );
  }

  @Post(':id/overdue')
  @Roles(AccountRole.owner, AccountRole.accountant)
  markOverdue(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) invoiceId: string,
  ) {
    return this.invoices.transition(
      user.tenantId,
      user.sub,
      invoiceId,
      'OVERDUE',
    );
  }

  @Post(':id/void')
  @Roles(AccountRole.owner, AccountRole.accountant)
  void(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) invoiceId: string,
    @Body() dto: VoidInvoiceDto,
  ) {
    return this.invoices.transition(
      user.tenantId,
      user.sub,
      invoiceId,
      'VOID',
      dto.reason,
    );
  }

  @Get(':id/pdf')
  async pdf(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) invoiceId: string,
    @Res() response: Response,
  ): Promise<void> {
    const stream = await this.invoices.createPdfStream(
      user.tenantId,
      invoiceId,
    );
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader(
      'Content-Disposition',
      `inline; filename="invoice-${invoiceId}.pdf"`,
    );
    stream.on('error', (error: Error) => response.destroy(error));
    stream.pipe(response);
  }
}
