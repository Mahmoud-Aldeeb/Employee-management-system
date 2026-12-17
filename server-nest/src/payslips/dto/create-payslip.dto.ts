import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsMongoId,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { SalaryComponentDto } from '../../salaries/dto/salary-component.dto.js';
import { MAX_COMPONENTS } from '../../salaries/salary-components.js';

export class CreatePayslipDto {
  @ApiProperty({ example: '64b7f0c2e1d3a4b5c6d7e8f9' })
  @IsMongoId()
  employeeId!: string;

  @ApiProperty({ minimum: 1, maximum: 12, example: 11 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @ApiProperty({ minimum: 2000, maximum: 2100, example: 2026 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @ApiPropertyOptional({
    type: Number,
    minimum: 0,
    description: 'Defaults to the current salary',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  basicSalary?: number;

  @ApiPropertyOptional({
    type: [SalaryComponentDto],
    description:
      "The salary's named lines for this payslip. Defaults to the current salary.",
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
    deprecated: true,
    description:
      'Kept for older clients: read as one earning component called "Allowances". Defaults to the current salary.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  allowances?: number;

  @ApiPropertyOptional({
    type: Number,
    minimum: 0,
    deprecated: true,
    description:
      'Kept for older clients: read as one deduction component called "Deductions on record". Defaults to the current salary.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  deductions?: number;
}
