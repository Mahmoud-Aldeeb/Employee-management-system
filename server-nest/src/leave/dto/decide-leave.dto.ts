import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { LeaveStatus } from '../../common/enums/leave-status.enum.js';

export const LEAVE_DECISIONS = [
  LeaveStatus.APPROVED,
  LeaveStatus.REJECTED,
] as const;

const REASON_REQUIRED = 'A reason is required when rejecting a request';

export class DecideLeaveDto {
  @ApiProperty({ enum: LEAVE_DECISIONS })
  @IsIn(LEAVE_DECISIONS)
  status!: (typeof LEAVE_DECISIONS)[number];

  @ApiPropertyOptional({
    maxLength: 300,
    description: 'Required when the request is rejected',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  })
  @ValidateIf(
    (dto: DecideLeaveDto) =>
      dto.status === LeaveStatus.REJECTED || dto.note !== undefined,
  )
  @IsString({ message: REASON_REQUIRED })
  @IsNotEmpty({ message: REASON_REQUIRED })
  @MaxLength(300)
  note?: string;
}
