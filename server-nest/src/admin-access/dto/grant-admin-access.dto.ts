import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';
import { UpdateAdminPermissionsDto } from './update-admin-permissions.dto.js';

export class GrantAdminAccessDto extends UpdateAdminPermissionsDto {
  @ApiProperty({ description: 'Employee record that becomes an admin account' })
  @IsMongoId()
  employeeId!: string;
}
