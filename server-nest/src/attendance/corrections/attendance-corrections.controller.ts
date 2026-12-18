import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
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
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import type { JwtPayload } from '../../auth/strategies/jwt.strategy.js';
import { Role } from '../../common/enums/role.enum.js';
import { PageQueryDto } from '../../common/pagination/page-query.dto.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import {
  attachmentHeader,
  MAX_DOCUMENT_BYTES,
  type UploadedDocument,
} from '../../documents/document-rules.js';
import { AttendanceCorrectionsService } from './attendance-corrections.service.js';
import { CreateCorrectionDto } from './dto/create-correction.dto.js';
import { DecideCorrectionDto } from './dto/decide-correction.dto.js';
import { ListCorrectionsQueryDto } from './dto/list-corrections-query.dto.js';

const EVIDENCE_LIMITS = {
  limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 },
};

@ApiTags('Attendance corrections')
@ApiCookieAuth()
@Controller('attendance/corrections')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AttendanceCorrectionsController {
  constructor(private readonly corrections: AttendanceCorrectionsService) {}

  @Post()
  @Roles(Role.EMPLOYEE)
  @UseInterceptors(FileInterceptor('file', EVIDENCE_LIMITS))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        type: { type: 'string' },
        date: { type: 'string' },
        checkIn: { type: 'string' },
        checkOut: { type: 'string' },
        reason: { type: 'string' },
        evidenceUrl: { type: 'string' },
        file: { type: 'string', format: 'binary' },
      },
      required: ['type', 'date', 'reason'],
    },
  })
  @ApiOperation({
    summary:
      'Ask to correct a day of attendance, with an optional PDF or picture to back it up; the direct manager decides (employee)',
  })
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateCorrectionDto,
    @UploadedFile() file: UploadedDocument | undefined,
  ) {
    return this.corrections.create(user.id, dto, file);
  }

  @Get(':correctionId/evidence')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'The file attached to a correction request, for the employee, their approver or an admin',
  })
  async evidence(
    @Param('correctionId', ParseObjectIdPipe) correctionId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const file = await this.corrections.evidenceFor(correctionId, user);
    return new StreamableFile(file.stream, {
      type: file.mimeType,
      disposition: attachmentHeader(file.name),
      length: file.sizeBytes,
    });
  }

  @Get()
  @Roles(Role.EMPLOYEE)
  @ApiOperation({ summary: 'Own correction requests (employee)' })
  mine(@CurrentUser() user: JwtPayload, @Query() query: PageQueryDto) {
    return this.corrections.listMine(user.id, query);
  }

  @Get('approvals')
  @Roles(Role.EMPLOYEE)
  @ApiOperation({
    summary:
      'Correction requests waiting for the signed-in manager and the ones they decided (employee)',
  })
  approvals(@CurrentUser() user: JwtPayload, @Query() query: PageQueryDto) {
    return this.corrections.listApprovals(user, query);
  }

  @Get('all')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: 'Every correction request with its approvals, read only (admin)',
  })
  all(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListCorrectionsQueryDto,
  ) {
    return this.corrections.listAll(query);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Approve or reject a correction: the manager it waits for, or an admin deciding on their behalf (employee or admin)',
  })
  decide(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: DecideCorrectionDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.corrections.decide(id, dto, actor);
  }
}
