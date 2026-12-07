import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class RecurringInvoiceLineDto {
  @IsString()
  @MaxLength(500)
  description!: string;

  @IsInt()
  @Min(-2_147_483_647)
  @Max(2_147_483_647)
  quantityMilli!: number;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  unitPriceCents!: number;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  discountCents = 0;

  @IsInt()
  @Min(0)
  @Max(10_000)
  vatRateBasisPoints!: number;
}

export class CreateRecurringInvoiceDto {
  @IsUUID()
  customerId!: string;

  @IsString()
  @MaxLength(200)
  name!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsEnum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'])
  frequency!: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

  @IsInt()
  @Min(0)
  @Max(365)
  dueDays!: number;

  @IsDateString()
  nextRunAt!: string;

  @IsOptional()
  @IsDateString()
  endAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ValidateNested({ each: true })
  @Type(() => RecurringInvoiceLineDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  lines!: RecurringInvoiceLineDto[];
}
