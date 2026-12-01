import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AccountRole } from '../generated/prisma/enums';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { CustomersService } from './customers.service';

@Controller('customers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Query('search') search?: string,
  ) {
    return this.customers.list(user.tenantId, search?.trim());
  }

  @Post()
  @Roles(AccountRole.owner, AccountRole.accountant)
  create(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body() dto: CreateCustomerDto,
  ) {
    return this.customers.create(user.tenantId, user.sub, dto);
  }

  @Patch(':id')
  @Roles(AccountRole.owner, AccountRole.accountant)
  update(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) customerId: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.customers.update(user.tenantId, user.sub, customerId, dto);
  }

  @Post(':id/archive')
  @Roles(AccountRole.owner, AccountRole.accountant)
  archive(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id', ParseUUIDPipe) customerId: string,
  ) {
    return this.customers.archive(user.tenantId, user.sub, customerId);
  }
}
