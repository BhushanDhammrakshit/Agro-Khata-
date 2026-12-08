import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UserRole } from '../entities/user.entity';
import {
  CreateDriverPayoutDto,
  CreateMaintenanceDto,
  CreateRenterDto,
  CreateRentalExpenseDto,
  CreateRentalTripPaymentDto,
  CreateRentalTripDto,
  CreateVehicleDocumentDto,
  UpdateDriverPayoutDto,
  UpdateMaintenanceDto,
  UpdateMaintenanceStatusDto,
  UpdateRentalExpenseDto,
  UpdateRentalTripDto,
  UpdateRenterDto,
  UpdateTripStatusDto,
} from './rental.dto';
import { RentalService } from './rental.service';

const WRITE_ROLES = [UserRole.OWNER, UserRole.STAFF];

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class RentalController {
  constructor(private readonly rentalService: RentalService) {}

  @Get('renters')
  listRenters() {
    return this.rentalService.listRenters();
  }

  @Post('renters')
  @Roles(...WRITE_ROLES)
  createRenter(@Body() dto: CreateRenterDto) {
    return this.rentalService.createRenter(dto);
  }

  @Patch('renters/:id')
  @Roles(...WRITE_ROLES)
  updateRenter(@Param('id') id: string, @Body() dto: UpdateRenterDto) {
    return this.rentalService.updateRenter(id, dto);
  }

  @Delete('renters/:id')
  @Roles(...WRITE_ROLES)
  deleteRenter(@Param('id') id: string) {
    return this.rentalService.deleteRenter(id);
  }

  @Get('trips')
  listTrips() {
    return this.rentalService.listTrips();
  }

  @Get('trips/:id/payments')
  listTripPayments(@Param('id') id: string) {
    return this.rentalService.listTripPayments(id);
  }

  @Post('trips/:id/payments')
  @Roles(...WRITE_ROLES)
  createTripPayment(
    @Param('id') id: string,
    @Body() dto: CreateRentalTripPaymentDto,
  ) {
    return this.rentalService.createTripPayment(id, dto);
  }

  @Post('trips')
  @Roles(...WRITE_ROLES)
  createTrip(@Body() dto: CreateRentalTripDto) {
    return this.rentalService.createTrip(dto);
  }

  @Patch('trips/:id/status')
  @Roles(...WRITE_ROLES)
  updateTripStatus(@Param('id') id: string, @Body() dto: UpdateTripStatusDto) {
    return this.rentalService.updateTripStatus(id, dto);
  }

  @Patch('trips/:id')
  @Roles(...WRITE_ROLES)
  updateTrip(@Param('id') id: string, @Body() dto: UpdateRentalTripDto) {
    return this.rentalService.updateTrip(id, dto);
  }

  @Delete('trips/:id')
  @Roles(...WRITE_ROLES)
  deleteTrip(@Param('id') id: string) {
    return this.rentalService.deleteTrip(id);
  }

  @Get('maintenance')
  listMaintenance() {
    return this.rentalService.listMaintenance();
  }

  @Post('maintenance')
  @Roles(...WRITE_ROLES)
  createMaintenance(@Body() dto: CreateMaintenanceDto) {
    return this.rentalService.createMaintenance(dto);
  }

  @Patch('maintenance/:id/status')
  @Roles(...WRITE_ROLES)
  updateMaintenanceStatus(
    @Param('id') id: string,
    @Body() dto: UpdateMaintenanceStatusDto,
  ) {
    return this.rentalService.updateMaintenanceStatus(id, dto);
  }

  @Patch('maintenance/:id')
  @Roles(...WRITE_ROLES)
  updateMaintenance(
    @Param('id') id: string,
    @Body() dto: UpdateMaintenanceDto,
  ) {
    return this.rentalService.updateMaintenance(id, dto);
  }

  @Delete('maintenance/:id')
  @Roles(...WRITE_ROLES)
  deleteMaintenance(@Param('id') id: string) {
    return this.rentalService.deleteMaintenance(id);
  }

  @Get('rental-expenses')
  listRentalExpenses(
    @Query('vehicleId') vehicleId?: string,
    @Query('tripId') tripId?: string,
  ) {
    return this.rentalService.listRentalExpenses(vehicleId, tripId);
  }

  @Post('rental-expenses')
  @Roles(...WRITE_ROLES)
  createRentalExpense(@Body() dto: CreateRentalExpenseDto) {
    return this.rentalService.createRentalExpense(dto);
  }

  @Patch('rental-expenses/:id')
  @Roles(...WRITE_ROLES)
  updateRentalExpense(
    @Param('id') id: string,
    @Body() dto: UpdateRentalExpenseDto,
  ) {
    return this.rentalService.updateRentalExpense(id, dto);
  }

  @Delete('rental-expenses/:id')
  @Roles(...WRITE_ROLES)
  deleteRentalExpense(@Param('id') id: string) {
    return this.rentalService.deleteRentalExpense(id);
  }

  @Get('driver-payouts')
  listDriverPayouts() {
    return this.rentalService.listDriverPayouts();
  }

  @Post('driver-payouts')
  @Roles(...WRITE_ROLES)
  createDriverPayout(@Body() dto: CreateDriverPayoutDto) {
    return this.rentalService.createDriverPayout(dto);
  }

  @Patch('driver-payouts/:id')
  @Roles(...WRITE_ROLES)
  updateDriverPayout(
    @Param('id') id: string,
    @Body() dto: UpdateDriverPayoutDto,
  ) {
    return this.rentalService.updateDriverPayout(id, dto);
  }

  @Delete('driver-payouts/:id')
  @Roles(...WRITE_ROLES)
  deleteDriverPayout(@Param('id') id: string) {
    return this.rentalService.deleteDriverPayout(id);
  }

  @Get('vehicles/:vehicleId/documents')
  listVehicleDocuments(@Param('vehicleId') vehicleId: string) {
    return this.rentalService.listVehicleDocuments(vehicleId);
  }

  @Post('vehicles/:vehicleId/documents')
  @Roles(...WRITE_ROLES)
  createVehicleDocument(
    @Param('vehicleId') vehicleId: string,
    @Body() dto: CreateVehicleDocumentDto,
  ) {
    return this.rentalService.createVehicleDocument(vehicleId, dto);
  }
}
