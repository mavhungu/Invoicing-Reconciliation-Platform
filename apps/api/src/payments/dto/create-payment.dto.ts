import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsDateString,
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
import { Type } from 'class-transformer';

const MAX_DATABASE_INT = 2_147_483_647;

export class CreatePaymentAllocationDto {
  @IsUUID()
  invoiceId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  amountCents!: number;
}

export class CreatePaymentDto {
  @IsDateString()
  paymentDate!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  amountCents!: number;

  @ValidateNested({ each: true })
  @Type(() => CreatePaymentAllocationDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  allocations!: CreatePaymentAllocationDto[];
}

