import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { LatenessPolicy } from '../../common/enums/lateness-policy.enum.js';
import {
  CURRENCY_PATTERN,
  MAX_COMPANY_NAME_LENGTH,
  MAX_DEPARTMENT_LENGTH,
  MAX_LATE_GRACE_MINUTES,
  MAX_PAY_DAYS,
  MAX_PAYROLL_DAYS_PER_MONTH,
  TIME_PATTERN,
} from '../company-settings.rules.js';

export class UpdateCompanySettingsDto {
  @ApiProperty({ example: 'Northwind Trading' })
  @IsString()
  @MaxLength(MAX_COMPANY_NAME_LENGTH)
  companyName!: string;

  @ApiPropertyOptional({
    example: 'EGP',
    description: 'The ISO 4217 code every amount is written in',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @Matches(CURRENCY_PATTERN, {
    message: 'currency must be a three-letter code like EGP',
  })
  currency?: string;

  @ApiProperty({ example: '09:00', description: 'Workday start, HH:mm' })
  @Matches(TIME_PATTERN, { message: 'workdayStart must be a time like 09:00' })
  workdayStart!: string;

  @ApiProperty({ example: '17:00', description: 'Workday end, HH:mm' })
  @Matches(TIME_PATTERN, { message: 'workdayEnd must be a time like 17:00' })
  workdayEnd!: string;

  @ApiProperty({
    example: 10,
    minimum: 0,
    maximum: MAX_LATE_GRACE_MINUTES,
    description: 'Minutes after the workday start before a check-in is late',
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_LATE_GRACE_MINUTES)
  lateGraceMinutes!: number;

  @ApiProperty({
    example: [5, 6],
    type: [Number],
    description: 'Weekend days, 0 = Sunday to 6 = Saturday',
  })
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weekendDays!: number[];

  @ApiProperty({
    example: ['Engineering', 'Human Resources'],
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  @MaxLength(MAX_DEPARTMENT_LENGTH, { each: true })
  departments!: string[];

  @ApiPropertyOptional({
    example: 1,
    minimum: 0,
    maximum: MAX_PAY_DAYS,
    description:
      'Days of pay one absent day costs in a payroll run; 0 charges nothing',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_PAY_DAYS)
  absencePayDays?: number;

  @ApiPropertyOptional({
    enum: LatenessPolicy,
    example: LatenessPolicy.NONE,
    description: 'How a payroll run charges lateness',
  })
  @IsOptional()
  @IsEnum(LatenessPolicy)
  latenessPolicy?: LatenessPolicy;

  @ApiPropertyOptional({
    example: 0.5,
    minimum: 0,
    maximum: MAX_PAY_DAYS,
    description: 'Days of pay one late day costs, for the per late day policy',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_PAY_DAYS)
  latenessPayDays?: number;

  @ApiPropertyOptional({
    example: 30,
    minimum: 1,
    maximum: MAX_PAYROLL_DAYS_PER_MONTH,
    description: 'The days a monthly salary is divided by for the daily rate',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAYROLL_DAYS_PER_MONTH)
  payrollDaysPerMonth?: number;
}
