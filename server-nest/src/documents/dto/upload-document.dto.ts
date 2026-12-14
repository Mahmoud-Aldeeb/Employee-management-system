import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { DocumentType } from '../../common/enums/document-type.enum.js';
import { MAX_DOCUMENT_TITLE } from '../document-rules.js';

export class UploadDocumentDto {
  @ApiProperty({ enum: DocumentType, example: DocumentType.CONTRACT })
  @IsEnum(DocumentType)
  type!: DocumentType;

  @ApiPropertyOptional({
    maxLength: MAX_DOCUMENT_TITLE,
    description: 'A short label, such as "2026 contract"',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(MAX_DOCUMENT_TITLE)
  title?: string;
}
