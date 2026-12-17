import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../auth/guards/permissions.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import type { JwtPayload } from '../../auth/strategies/jwt.strategy.js';
import { Role } from '../../common/enums/role.enum.js';
import { CommitImportDto } from './dto/commit-import.dto.js';
import { importTemplateFileName } from './import-columns.js';
import {
  EmployeesImportService,
  MAX_IMPORT_BYTES,
  type UploadedSheet,
} from './employees-import.service.js';

const UPLOAD_LIMITS = { limits: { fileSize: MAX_IMPORT_BYTES, files: 1 } };
const SHEET_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@ApiTags('Employee import')
@ApiCookieAuth()
@Controller('employees/import')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(Role.ADMIN)
export class EmployeesImportController {
  constructor(private readonly imports: EmployeesImportService) {}

  @Get('template')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'The empty sheet an import reads, with its column headers (admin)',
  })
  template() {
    const sheet = this.imports.template();
    return new StreamableFile(sheet, {
      type: SHEET_TYPE,
      disposition: `attachment; filename="${importTemplateFileName()}"`,
      length: sheet.length,
    });
  }

  @Post('preview')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', UPLOAD_LIMITS))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({
    summary:
      'Read a sheet and say, row by row, what importing it would create and what is wrong with it; nothing is written (admin)',
  })
  preview(
    @UploadedFile() file: UploadedSheet | undefined,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.imports.preview(file, actor);
  }

  @Post('commit')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Create the employees of a previewed sheet, all of them or none, and email the invitations (admin)',
  })
  commit(@Body() dto: CommitImportDto, @CurrentUser() actor: JwtPayload) {
    return this.imports.commit(dto.batchId, dto.sendInvitations, actor);
  }
}
