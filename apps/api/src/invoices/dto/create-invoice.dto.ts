import { Transform, Type } from 'class-transformer';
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
  MinLength,
  ValidateNested,
} from 'class-validator';

const MAX_DATABASE_INT = 2_147_483_647;

export class CreateInvoiceLineDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  description!: string;

  @IsInt()
  @Min(-MAX_DATABASE_INT)
  @Max(MAX_DATABASE_INT)
  quantityMilli!: number;

  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  unitPriceCents!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  discountCents = 0;

  @IsInt()
  @Min(0)
  @Max(10_000)
  vatRateBasisPoints!: number;
}

export class CreateInvoiceDto {
  @IsUUID()
  customerId!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsDateString()
  dueDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceLineDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  lines!: CreateInvoiceLineDto[];
}
