import { IsBoolean, IsEmail, IsEnum, IsOptional, IsPhoneNumber, IsString, MinLength, IsNumber, Min, Max } from 'class-validator';
import { BusinessType, SubscriptionPlan } from '../../entities/tenant.entity';

export class RegisterTenantDto {
  @IsOptional()
  @IsEnum(SubscriptionPlan)
  subscriptionPlan?: SubscriptionPlan;

  @IsOptional()
  @IsEnum(BusinessType)
  businessType?: BusinessType;

  @IsOptional()
  @IsString()
  rentalInvoicePrefix?: string;

  @IsOptional()
  @IsEnum(['per_day', 'per_km', 'per_hour', 'fixed_package'])
  defaultPricingUnit?: 'per_day' | 'per_km' | 'per_hour' | 'fixed_package';

  @IsOptional()
  @IsBoolean()
  gstEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  gstRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reminderLeadDays?: number;
  @IsString()
  @MinLength(2)
  companyName: string;

  @IsString()
  @MinLength(2)
  legalName: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  pan?: string;

  @IsString()
  @MinLength(2)
  ownerName: string;

  @IsOptional()
  @IsPhoneNumber(undefined, { message: 'Enter a valid mobile number, e.g. +919876543210' })
  ownerPhone?: string;

  @IsEmail(undefined, { message: 'Enter a valid email address.' })
  ownerEmail: string;

  @IsString()
  @MinLength(8)
  password: string;
}
