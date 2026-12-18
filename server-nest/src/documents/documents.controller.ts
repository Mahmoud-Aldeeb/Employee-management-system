import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { Role } from '../common/enums/role.enum.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import {
  attachmentHeader,
  MAX_DOCUMENT_BYTES,
  type UploadedDocument,
} from './document-rules.js';
import { UploadDocumentDto } from './dto/upload-document.dto.js';
import { DocumentsService } from './documents.service.js';

const UPLOAD_LIMITS = {
  limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 },
};

@ApiTags('Documents')
@ApiCookieAuth()
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get('documents/mine')
  @ApiOperation({
    summary: 'The documents attached to the signed-in employee record',
  })
  mine(@CurrentUser() actor: JwtPayload) {
    return this.documents.listMine(actor);
  }

  @Get('documents/mine/:documentId/file')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Download one of your own documents as an attachment',
  })
  async downloadMine(
    @Param('documentId', ParseObjectIdPipe) documentId: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.stream(await this.documents.fileForMine(documentId, actor));
  }

  @Post('documents/mine')
  @UseInterceptors(FileInterceptor('file', UPLOAD_LIMITS))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        type: { type: 'string', enum: ['CONTRACT', 'ID', 'CERTIFICATE', 'OTHER'] },
        title: { type: 'string' },
      },
      required: ['file', 'type'],
    },
  })
  @ApiOperation({
    summary:
      'Attach a PDF, JPG or PNG to your own record, up to 10 MB (employee)',
  })
  uploadMine(
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file: UploadedDocument | undefined,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.documents.uploadForMine(dto, file, actor);
  }

  @Delete('documents/mine/:documentId')
  @ApiOperation({
    summary: 'Remove a document you uploaded to your own record (employee)',
  })
  removeMine(
    @Param('documentId', ParseObjectIdPipe) documentId: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.documents.removeMine(documentId, actor);
  }

  @Get('employees/:employeeId/documents')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: 'The documents of one employee (admin)',
  })
  list(
    @Param('employeeId', ParseObjectIdPipe) employeeId: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.documents.listForEmployee(employeeId, actor);
  }

  @Post('employees/:employeeId/documents')
  @Roles(Role.ADMIN)
  @UseInterceptors(FileInterceptor('file', UPLOAD_LIMITS))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        type: { type: 'string', enum: ['CONTRACT', 'ID', 'CERTIFICATE', 'OTHER'] },
        title: { type: 'string' },
      },
      required: ['file', 'type'],
    },
  })
  @ApiOperation({
    summary:
      'Attach a PDF, JPG or PNG to an employee record, up to 10 MB (admin)',
  })
  upload(
    @Param('employeeId', ParseObjectIdPipe) employeeId: string,
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file: UploadedDocument | undefined,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.documents.upload(employeeId, dto, file, actor);
  }

  @Get('employees/:employeeId/documents/:documentId/file')
  @Roles(Role.ADMIN)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Download one document of an employee as an attachment (admin)',
  })
  async download(
    @Param('employeeId', ParseObjectIdPipe) employeeId: string,
    @Param('documentId', ParseObjectIdPipe) documentId: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.stream(
      await this.documents.fileForEmployee(employeeId, documentId, actor),
    );
  }

  @Delete('employees/:employeeId/documents/:documentId')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Delete a document of an employee (admin)' })
  remove(
    @Param('employeeId', ParseObjectIdPipe) employeeId: string,
    @Param('documentId', ParseObjectIdPipe) documentId: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.documents.remove(employeeId, documentId, actor);
  }

  private stream(file: {
    stream: NodeJS.ReadableStream;
    name: string;
    mimeType: string;
    sizeBytes: number;
  }) {
    if (!file.stream) {
      throw new BadRequestException('The file is not available');
    }

    return new StreamableFile(file.stream as never, {
      type: file.mimeType,
      disposition: attachmentHeader(file.name),
      length: file.sizeBytes,
    });
  }
}
