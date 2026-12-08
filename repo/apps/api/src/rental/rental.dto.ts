import {
  IsBoolean,
  IsArray,
  IsDateString,
  IsIn,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

export class CreateRenterDto {
  @IsString() @MinLength(2) name: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() alternatePhone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsIn(['individual', 'company']) renterType?:
    'individual' | 'company';
  @IsOptional() @IsString() gstin?: string;
  @IsOptional() @IsString() idProofType?: string;
  @IsOptional() @IsString() idProofNumber?: string;
  @IsOptional() @IsString() idProofFile?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsBoolean() doNotRent?: boolean;
}

export class UpdateRenterDto extends CreateRenterDto {}

export class CreateRentalTripDto {
  @IsUUID() renterId: string;
  @IsUUID() vehicleId: string;
  @IsOptional() @IsUUID() driverId?: string;
  @IsOptional() @IsBoolean() selfDrive?: boolean;
  @IsOptional() @IsString() pickupLocation?: string;
  @IsOptional() @IsString() destination?: string;
  @IsDateString() startsAt: string;
  @IsDateString() expectedEndAt: string;
  @IsOptional() @IsNumberString() includedKm?: string;
  @IsOptional() @IsNumberString() extraKmRate?: string;
  @IsOptional() @IsNumberString() extraHourRate?: string;
  @IsOptional() @IsNumberString() discount?: string;
  @IsOptional() @IsNumberString() finalAmount?: string;
  @IsOptional() @IsIn(['paid', 'unpaid']) paymentStatus?: 'paid' | 'unpaid';
  @IsOptional() @IsNumberString() securityDeposit?: string;
  @IsOptional() @IsNumberString() advanceReceived?: string;
  @IsOptional() @IsDateString() paymentDate?: string;
  @IsOptional() @IsString() paymentMode?: string;
  @IsOptional() @IsString() startingFuelLevel?: string;
  @IsOptional() @IsString() startConditionNotes?: string;
  @IsOptional() @IsString() notes?: string;
}

export class UpdateRentalTripDto {
  @IsOptional() @IsUUID() renterId?: string;
  @IsOptional() @IsUUID() vehicleId?: string;
  @IsOptional() @IsUUID() driverId?: string;
  @IsOptional() @IsBoolean() selfDrive?: boolean;
  @IsOptional() @IsString() pickupLocation?: string;
  @IsOptional() @IsString() destination?: string;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() expectedEndAt?: string;
  @IsOptional() @IsNumberString() includedKm?: string;
  @IsOptional() @IsNumberString() extraKmRate?: string;
  @IsOptional() @IsNumberString() extraHourRate?: string;
  @IsOptional() @IsNumberString() discount?: string;
  @IsOptional() @IsNumberString() finalAmount?: string;
  @IsOptional() @IsNumberString() securityDeposit?: string;
  @IsOptional() @IsNumberString() advanceReceived?: string;
  @IsOptional() @IsString() paymentMode?: string;
  @IsOptional() @IsString() startingFuelLevel?: string;
  @IsOptional() @IsString() startConditionNotes?: string;
  @IsOptional() @IsString() notes?: string;
}

export class UpdateTripStatusDto {
  @IsIn(['ongoing', 'completed', 'cancelled']) status:
    'ongoing' | 'completed' | 'cancelled';
  @IsOptional() @IsDateString() actualEndAt?: string;
  @IsOptional() @IsNumberString() kmDriven?: string;
  @IsOptional() @IsNumberString() extraCharges?: string;
  @IsOptional() @IsNumberString() damageCharges?: string;
  @IsOptional() @IsNumberString() depositRefunded?: string;
  @IsOptional() @IsString() endingFuelLevel?: string;
  @IsOptional() @IsString() endConditionNotes?: string;
}

export class CreateRentalTripPaymentDto {
  @IsNumberString() amount: string;
  @IsDateString() paymentDate: string;
  @IsIn(['cash', 'upi', 'bank_transfer', 'cheque', 'card', 'other'])
  paymentMode: string;
  @IsOptional() @IsString() referenceNo?: string;
  @IsOptional() @IsString() notes?: string;
}

export class CreateMaintenanceDto {
  @IsUUID() vehicleId: string;
  @IsIn(['service', 'repair', 'tyres', 'battery', 'other'])
  maintenanceType: string;
  @IsDateString() maintenanceDate: string;
  @IsOptional() @IsNumberString() odometer?: string;
  @IsOptional() @IsString() garageVendor?: string;
  @IsNumberString() cost: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() billPhoto?: string;
  @IsOptional() @IsDateString() nextServiceDate?: string;
  @IsOptional() @IsNumberString() nextServiceKm?: string;
  @IsOptional() @IsIn(['in_progress', 'completed']) status?:
    'in_progress' | 'completed';
}

export class UpdateMaintenanceStatusDto {
  @IsIn(['in_progress', 'completed']) status: 'in_progress' | 'completed';
}

export class UpdateMaintenanceDto extends CreateMaintenanceDto {}

export class CreateDriverPayoutDto {
  @IsUUID() driverId: string;
  @IsDateString() periodFrom: string;
  @IsDateString() periodTo: string;
  @IsOptional() @IsNumberString() basePay?: string;
  @IsOptional() @IsNumberString() tripAllowances?: string;
  @IsOptional() @IsNumberString() advancesDeducted?: string;
  @IsNumberString() netPaid: string;
  @IsArray() @IsUUID('4', { each: true }) tripIds: string[];
  @IsDateString() paymentDate: string;
  @IsString() paymentMode: string;
  @IsOptional() @IsString() notes?: string;
}

export class UpdateDriverPayoutDto extends CreateDriverPayoutDto {}

export class CreateRentalExpenseDto {
  @IsOptional() @IsUUID() tripId?: string;
  @IsOptional() @IsUUID() vehicleId?: string;
  @IsDateString() expenseDate: string;
  @IsString() @MinLength(1) category: string;
  @IsNumberString() amount: string;
  @IsIn(['owner', 'driver', 'renter']) paidBy: 'owner' | 'driver' | 'renter';
  @IsString() paymentMode: string;
  @IsOptional() @IsString() billPhoto?: string;
  @IsOptional() @IsNumberString() litres?: string;
  @IsOptional() @IsNumberString() ratePerLitre?: string;
  @IsOptional() @IsNumberString() odometer?: string;
  @IsOptional() @IsString() notes?: string;
}

export class UpdateRentalExpenseDto extends CreateRentalExpenseDto {}

export class CreateVehicleDocumentDto {
  @IsString() @MinLength(2) documentType: string;
  @IsOptional() @IsString() documentNumber?: string;
  @IsOptional() @IsString() fileName?: string;
  @IsString() @MinLength(1) fileData: string;
}
