import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../entities/user.entity';
import { InvoiceStatus } from '../entities/invoice-status.enum';
import { SalesInvoicesService } from './sales-invoices.service';
import { CreateSalesInvoiceDto } from './dto/create-sales-invoice.dto';
import { UpdateSalesInvoiceDto } from './dto/update-sales-invoice.dto';
import { CreatePaymentDto } from '../common/dto/create-payment.dto';
import { PayCustomerDto } from './dto/pay-customer.dto';

const WRITE_ROLES = [UserRole.OWNER, UserRole.STAFF];

@Controller('sales-invoices')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SalesInvoicesController {
  constructor(private readonly salesInvoicesService: SalesInvoicesService) {}

  @Get()
  list(
    @Query('partyId') partyId?: string,
    @Query('status') status?: InvoiceStatus,
    @Query('page') page?: string,
  ) {
    if (page !== undefined) {
      return this.salesInvoicesService.listPage(
        Number(page),
        partyId,
        status,
      );
    }
    return this.salesInvoicesService.list(partyId, status);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.salesInvoicesService.findOneOrThrow(id);
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Body() dto: CreateSalesInvoiceDto) {
    return this.salesInvoicesService.create(dto);
  }

  @Patch(':id')
  @Roles(...WRITE_ROLES)
  update(@Param('id') id: string, @Body() dto: UpdateSalesInvoiceDto) {
    return this.salesInvoicesService.update(id, dto);
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  remove(@Param('id') id: string) {
    return this.salesInvoicesService.remove(id);
  }

  @Post(':id/send')
  @Roles(...WRITE_ROLES)
  markSent(@Param('id') id: string) {
    return this.salesInvoicesService.markSent(id);
  }

  @Post(':id/payments')
  @Roles(...WRITE_ROLES)
  addPayment(@Param('id') id: string, @Body() dto: CreatePaymentDto) {
    return this.salesInvoicesService.addPayment(id, dto);
  }

  // Bulk customer payment: allocates one lump sum across their outstanding invoices, oldest first.
  @Post('pay-customer')
  @Roles(...WRITE_ROLES)
  payCustomer(@Body() dto: PayCustomerDto) {
    return this.salesInvoicesService.recordCustomerPayment(dto);
  }
}
