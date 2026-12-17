import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { SalaryComponentBasis } from '../../common/enums/salary-component-basis.enum.js';
import { SalaryComponentKind } from '../../common/enums/salary-component-kind.enum.js';
import { MAX_COMPONENT_NAME } from '../salary-components.js';

/** One named line of a salary, as it arrives from the admin screens. */
export class SalaryComponentDto {
  @ApiProperty({ example: 'Social insurance' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_COMPONENT_NAME)
  name!: string;

  @ApiProperty({ enum: SalaryComponentKind, example: SalaryComponentKind.DEDUCTION })
  @IsEnum(SalaryComponentKind)
  kind!: SalaryComponentKind;

  @ApiProperty({
    enum: SalaryComponentBasis,
    example: SalaryComponentBasis.PERCENT_OF_BASIC,
    description:
      'FIXED is an amount in the company currency; PERCENT_OF_BASIC is a share of the basic salary',
  })
  @IsEnum(SalaryComponentBasis)
  basis!: SalaryComponentBasis;

  @ApiProperty({
    type: Number,
    minimum: 0,
    example: 11,
    description: 'An amount, or a percentage of the basic salary up to 100',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  value!: number;
}
