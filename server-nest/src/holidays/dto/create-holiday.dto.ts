import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsString, Matches, MaxLength } from 'class-validator';
import { MAX_HOLIDAY_NAME_LENGTH } from '../holidays.rules.js';

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class CreateHolidayDto {
  @ApiProperty({ example: 'Coptic Christmas' })
  @IsString()
  @MaxLength(MAX_HOLIDAY_NAME_LENGTH)
  name!: string;

  @ApiProperty({
    example: '2027-01-07',
    description: 'The holiday day, YYYY-MM-DD',
  })
  @Matches(DAY_PATTERN, { message: 'date must be a day like 2027-01-07' })
  date!: string;

  @ApiProperty({
    example: true,
    description: 'Whether the holiday comes back on the same day every year',
  })
  @IsBoolean()
  repeatsYearly!: boolean;
}
