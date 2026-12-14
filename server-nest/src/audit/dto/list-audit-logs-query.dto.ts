import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { PageQueryDto } from '../../common/pagination/page-query.dto.js';
import { AuditAction } from '../audit.types.js';

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class ListAuditLogsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: AuditAction })
  @IsOptional()
  @IsEnum(AuditAction)
  action?: AuditAction;

  @ApiPropertyOptional({ description: 'Matches the actor email or the target' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ example: '2026-11-01', description: 'Cairo day' })
  @IsOptional()
  @Matches(DAY_PATTERN)
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Cairo day' })
  @IsOptional()
  @Matches(DAY_PATTERN)
  @IsISO8601({ strict: true })
  to?: string;
}
