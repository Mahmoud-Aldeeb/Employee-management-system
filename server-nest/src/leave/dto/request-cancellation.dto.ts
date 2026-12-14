import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CANCELLATION_REASON_MAX } from '../cancellation.js';

export class RequestCancellationDto {
  @ApiPropertyOptional({
    maxLength: CANCELLATION_REASON_MAX,
    description: 'Why the leave is being withdrawn or cancelled',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(CANCELLATION_REASON_MAX)
  reason?: string;
}
