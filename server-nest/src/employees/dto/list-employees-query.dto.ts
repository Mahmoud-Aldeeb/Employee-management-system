import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { SearchablePageQueryDto } from '../../common/pagination/page-query.dto.js';

export class ListEmployeesQueryDto extends SearchablePageQueryDto {
  @ApiPropertyOptional({ example: 'Engineering' })
  @IsOptional()
  @IsString()
  department?: string;
}
