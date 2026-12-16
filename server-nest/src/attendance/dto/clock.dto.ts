import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ClockDirection } from '../../common/enums/clock-direction.enum.js';

export class LocationSampleDto {
  @ApiProperty({ minimum: -90, maximum: 90 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ minimum: -180, maximum: 180 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiProperty({
    description: 'Accuracy radius in meters reported by the device',
  })
  @IsNumber()
  @Min(0)
  @Max(100_000)
  accuracy!: number;

  @ApiProperty({
    description: 'When the device took the reading (epoch milliseconds)',
  })
  @IsInt()
  @Min(0)
  capturedAt!: number;
}

export class ClockDto {
  @ApiProperty({
    enum: ClockDirection,
    description: 'The button the employee pressed',
  })
  @IsEnum(ClockDirection)
  direction!: ClockDirection;

  @ApiPropertyOptional({ type: LocationSampleDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocationSampleDto)
  location?: LocationSampleDto;
}
