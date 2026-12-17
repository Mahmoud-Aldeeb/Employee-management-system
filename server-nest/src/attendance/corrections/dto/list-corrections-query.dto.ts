import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { LeaveStatus } from '../../../common/enums/leave-status.enum.js';
import { SearchablePageQueryDto } from '../../../common/pagination/page-query.dto.js';

export class ListCorrectionsQueryDto extends SearchablePageQueryDto {
  @ApiPropertyOptional({ enum: LeaveStatus })
  @IsOptional()
  @IsEnum(LeaveStatus)
  status?: LeaveStatus;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 365,
    description:
      'Only requests still pending after at least this many days (admin list)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  waitingDays?: number;
}
