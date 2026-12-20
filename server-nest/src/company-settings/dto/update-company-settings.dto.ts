import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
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
import { PayrollMonthBasis } from '../../common/enums/payroll-month-basis.enum.js';
import {
  CURRENCY_PATTERN,
  MAX_LEAVE_DAYS,
  MAX_LEAVE_WAITING_MONTHS,
  MAX_SENIOR_YEARS,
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
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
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
    enum: PayrollMonthBasis,
    example: PayrollMonthBasis.FIXED_DAYS,
    description:
      'How a payroll run counts the days of a month: a fixed count or the days the company works',
  })
  @IsOptional()
  @IsEnum(PayrollMonthBasis)
  payrollMonthBasis?: PayrollMonthBasis;

  @ApiPropertyOptional({
    example: 30,
    minimum: 1,
    maximum: MAX_PAYROLL_DAYS_PER_MONTH,
    description:
      'The days a monthly salary is divided by, when a month is a fixed count',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAYROLL_DAYS_PER_MONTH)
  payrollDaysPerMonth?: number;

  @ApiPropertyOptional({
    example: 15,
    minimum: 0,
    maximum: MAX_LEAVE_DAYS,
    description: 'Annual leave days in the first year of service',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_LEAVE_DAYS)
  leaveAnnualFirstYear?: number;

  @ApiPropertyOptional({
    example: 21,
    minimum: 0,
    maximum: MAX_LEAVE_DAYS,
    description: 'Annual leave days a year after the first year',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_LEAVE_DAYS)
  leaveAnnualStandard?: number;

  @ApiPropertyOptional({
    example: 30,
    minimum: 0,
    maximum: MAX_LEAVE_DAYS,
    description: 'Annual leave days a year after the long-service threshold',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_LEAVE_DAYS)
  leaveAnnualSenior?: number;

  @ApiPropertyOptional({
    example: 10,
    minimum: 1,
    maximum: MAX_SENIOR_YEARS,
    description: 'Years of service before the long-service entitlement applies',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_SENIOR_YEARS)
  leaveSeniorAfterYears?: number;

  @ApiPropertyOptional({
    example: 6,
    minimum: 0,
    maximum: MAX_LEAVE_WAITING_MONTHS,
    description: 'Months of service before annual leave may be taken',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_LEAVE_WAITING_MONTHS)
  leaveAnnualWaitingMonths?: number;

  @ApiPropertyOptional({
    example: 7,
    minimum: 0,
    maximum: MAX_LEAVE_DAYS,
    description: 'Casual leave days an employee may take in a year',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_LEAVE_DAYS)
  leaveCasualPerYear?: number;

  @ApiPropertyOptional({
    example: 2,
    minimum: 0,
    maximum: MAX_LEAVE_DAYS,
    description: 'Casual leave days one request may cover',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_LEAVE_DAYS)
  leaveCasualMaxPerRequest?: number;

  @ApiPropertyOptional({
    example: false,
    description: 'Whether days left at the end of a year move into the next',
  })
  @IsOptional()
  @IsBoolean()
  leaveCarryOverEnabled?: boolean;

  @ApiPropertyOptional({
    example: 5,
    minimum: 0,
    maximum: MAX_LEAVE_DAYS,
    description: 'The most days a year may carry into the next',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_LEAVE_DAYS)
  leaveCarryOverMaxDays?: number;
}
