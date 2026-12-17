import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsMongoId, IsOptional } from 'class-validator';

export class CommitImportDto {
  @ApiProperty({
    description: 'The batch id the preview returned',
    example: '6760f0c2e1d3a4b5c6d7e8f9',
  })
  @IsMongoId()
  batchId!: string;

  @ApiPropertyOptional({
    default: true,
    description:
      'Email each new employee an invitation to set their password. Leave it out to keep the accounts without an invitation; an admin can send one later.',
  })
  @IsOptional()
  @IsBoolean()
  sendInvitations?: boolean;
}
