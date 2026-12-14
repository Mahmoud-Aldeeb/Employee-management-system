import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { LeaveStatus } from '../../../common/enums/leave-status.enum.js';
import { SearchablePageQueryDto } from '../../../common/pagination/page-query.dto.js';

export class ListCorrectionsQueryDto extends SearchablePageQueryDto {
  @ApiPropertyOptional({ enum: LeaveStatus })
  @IsOptional()
  @IsEnum(LeaveStatus)
  status?: LeaveStatus;
}
