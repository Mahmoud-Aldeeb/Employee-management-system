import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';
import { CorrectionType } from '../../../common/enums/correction-type.enum.js';

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateCorrectionDto {
  @ApiProperty({ enum: CorrectionType })
  @IsEnum(CorrectionType)
  type!: CorrectionType;

  @ApiProperty({
    example: '2026-11-26',
    description: 'The day to correct, within the last 14 days (Cairo time)',
  })
  @Matches(DAY, { message: 'date must be a day like 2026-11-26' })
  date!: string;

  @ApiPropertyOptional({
    example: '09:05',
    description: 'Arrival time in Cairo, 24 hour clock',
  })
  @IsOptional()
  @Matches(CLOCK_TIME, { message: 'checkIn must be a time like 09:05' })
  checkIn?: string;

  @ApiPropertyOptional({
    example: '17:30',
    description: 'Departure time in Cairo, 24 hour clock',
  })
  @IsOptional()
  @Matches(CLOCK_TIME, { message: 'checkOut must be a time like 17:30' })
  checkOut?: string;

  @ApiProperty({ maxLength: 500, example: 'I forgot to clock out' })
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({
    maxLength: 300,
    description: 'A link that backs the request up, such as a ticket or a pull request',
  })
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(300)
  evidenceUrl?: string;
}
