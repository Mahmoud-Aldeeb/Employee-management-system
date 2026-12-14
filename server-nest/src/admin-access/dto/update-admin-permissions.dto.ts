import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsEnum } from 'class-validator';
import { AdminPermission } from '../../common/enums/admin-permission.enum.js';

export class UpdateAdminPermissionsDto {
  @ApiProperty({ enum: AdminPermission, isArray: true })
  @IsArray()
  @IsEnum(AdminPermission, { each: true })
  permissions!: AdminPermission[];
}
