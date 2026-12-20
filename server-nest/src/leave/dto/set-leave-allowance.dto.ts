import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MAX_LEAVE_DAYS } from '../../company-settings/company-settings.rules.js';

export const MAX_ALLOWANCE_REASON = 200;

export class SetLeaveAllowanceDto {
  @ApiProperty({
    example: 25,
    minimum: 0,
    maximum: MAX_LEAVE_DAYS,
    description: "The days this employee's allowance is for the year",
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_LEAVE_DAYS)
  days!: number;

  @ApiProperty({ example: 'Long service agreed with the owner' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_ALLOWANCE_REASON)
  reason!: string;
}
