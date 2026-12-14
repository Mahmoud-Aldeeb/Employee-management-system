import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { DEPARTMENTS } from '../../common/constants/departments.js';
import { SearchablePageQueryDto } from '../../common/pagination/page-query.dto.js';

export class ListEmployeesQueryDto extends SearchablePageQueryDto {
  @ApiPropertyOptional({ enum: [...DEPARTMENTS] })
  @IsOptional()
  @IsIn(DEPARTMENTS)
  department?: string;
}
