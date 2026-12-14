import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional } from 'class-validator';

export class LinkAdminEmployeeDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'Employee record this admin also works as; null removes the link',
  })
  @IsOptional()
  @IsMongoId()
  employeeId?: string | null;
}
