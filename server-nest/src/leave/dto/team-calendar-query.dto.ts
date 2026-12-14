import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches } from 'class-validator';

export class TeamCalendarQueryDto {
  @ApiPropertyOptional({
    example: '2026-12',
    description:
      'Month formatted as YYYY-MM; defaults to the current month in Cairo',
  })
  @IsOptional()
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/, {
    message: 'month must be formatted as YYYY-MM',
  })
  month?: string;

  @ApiPropertyOptional({
    example: 'Engineering',
    description: 'Admins only; employees always see their own department',
  })
  @IsOptional()
  @IsString()
  department?: string;
}
