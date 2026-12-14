import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Secret#12345' })
  @IsString()
  @IsNotEmpty()
  password!: string;

  @ApiPropertyOptional({
    enum: ['admin', 'employee'],
    deprecated: true,
    description:
      'Ignored. Kept only so clients that still send the old door selector are not rejected; the role comes from the account',
  })
  @IsOptional()
  @IsIn(['admin', 'employee'])
  role_type?: 'admin' | 'employee';
}
