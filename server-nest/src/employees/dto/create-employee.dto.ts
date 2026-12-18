import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
  MaxLength,
  IsBoolean,
  IsMongoId,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Role } from '../../common/enums/role.enum.js';
import { SalaryComponentDto } from '../../salaries/dto/salary-component.dto.js';
import { MAX_COMPONENTS } from '../../salaries/salary-components.js';

export class CreateEmployeeDto {
  @ApiProperty({ example: 'Mona' })
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @ApiProperty({ example: 'Hassan' })
  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @ApiProperty({ example: 'mona.hassan@company.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '01000000000' })
  @IsString()
  @IsNotEmpty()
  phone!: string;

  @ApiProperty({ example: 'Backend Engineer' })
  @IsString()
  @IsNotEmpty()
  position!: string;

  @ApiPropertyOptional({
    example: 'Engineering',
    description:
      'One of the departments in the company settings; the first one by default',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  department?: string;

  @ApiPropertyOptional({ type: Number, minimum: 0, example: 5000, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  basicSalary?: number;

  @ApiPropertyOptional({
    type: [SalaryComponentDto],
    description:
      'Everything the pay is made of beyond the basic salary, each line named: allowances, insurance, tax, a loan. Send this instead of allowances and deductions.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_COMPONENTS)
  @ValidateNested({ each: true })
  @Type(() => SalaryComponentDto)
  components?: SalaryComponentDto[];

  @ApiPropertyOptional({
    type: Number,
    minimum: 0,
    example: 500,
    default: 0,
    deprecated: true,
    description:
      'Kept for older clients: read as one earning component called "Allowances". Use components instead.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  allowances?: number;

  @ApiPropertyOptional({
    type: Number,
    minimum: 0,
    example: 200,
    default: 0,
    deprecated: true,
    description:
      'Kept for older clients: read as one deduction component called "Deductions on record". Use components instead.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  deductions?: number;

  @ApiPropertyOptional({
    example: 'EMP-014',
    description:
      'Leave it out and the next number is given. An admin can change it later.',
  })
  @IsOptional()
  @IsString()
  // An empty value asks for no change: a number cannot be cleared.
  @Matches(/^([A-Za-z0-9][A-Za-z0-9/-]{1,19})?$/, {
    message: 'A staff number is 2 to 20 letters, digits, dashes or slashes',
  })
  staffNumber?: string;

  @ApiProperty({ example: '2026-01-15', description: 'ISO date' })
  @IsDateString()
  joinDate!: string;

  @ApiPropertyOptional({
    minLength: 8,
    maxLength: 72,
    example: 'Temp#12345',
    description: 'Leave it out to email the employee an invitation instead',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password?: string;

  @ApiPropertyOptional({ enum: Role, default: Role.EMPLOYEE })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({ example: 'Joined from the platform team' })
  @IsOptional()
  @IsString()
  bio?: string;

  @ApiPropertyOptional({
    default: false,
    description:
      'Field or remote staff who may clock in away from the work locations',
  })
  @IsOptional()
  @IsBoolean()
  canCheckInAnywhere?: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'Employee id of the direct manager; null or omitted for the top of the hierarchy',
  })
  @IsOptional()
  @IsMongoId()
  managerId?: string | null;
}
