import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { Readable } from 'stream';
import { AuditService } from '../audit/audit.service.js';
import { describeValues } from '../audit/audit-diff.js';
import { AuditAction } from '../audit/audit.types.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { DocumentType } from '../common/enums/document-type.enum.js';
import { Role } from '../common/enums/role.enum.js';
import { isDemoEmail } from '../demo/demo.constants.js';
import { fullName } from '../employees/employee-name.js';
import { EmployeesService } from '../employees/employees.service.js';
import type { UploadDocumentDto } from './dto/upload-document.dto.js';
import {
  DEMO_KEEP_HOURS,
  DEMO_MAX_TOTAL_BYTES,
  documentProblem,
  limitsFor,
  megabytes,
  safeOriginalName,
  sniffDocumentType,
  storedNameFor,
  type UploadedDocument,
} from './document-rules.js';
import { DocumentStorageService } from './document-storage.service.js';
import { EmployeeDocument } from './schemas/employee-document.schema.js';

export interface DocumentView {
  id: string;
  employeeId: string;
  type: DocumentType;
  title: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
  downloadUrl: string;
  /** True when the signed-in account uploaded this file itself. */
  uploadedByMe: boolean;
}

export interface DocumentFile {
  stream: Readable;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

interface StoredDocument {
  _id: unknown;
  employeeId: unknown;
  type: DocumentType;
  title: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
  uploadedById: unknown;
}

/**
 * Files attached to an employee record: contracts, IDs, certificates. An admin
 * who manages the employee can list, upload and delete any of them; the
 * employee lists, downloads and uploads to their own record, and may delete
 * only what they uploaded themselves. Nothing is ever served from a public
 * URL: every byte goes through a signed-in request that passes these checks.
 */
@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    @InjectModel(EmployeeDocument.name)
    private readonly documentModel: Model<EmployeeDocument>,
    private readonly employees: EmployeesService,
    private readonly storage: DocumentStorageService,
    private readonly audit: AuditService,
  ) {}

  /** The documents of one employee, for an admin or for that employee. */
  async listForEmployee(employeeId: string, actor: JwtPayload) {
    const employee = await this.employees.findById(employeeId);
    if (!employee) throw new NotFoundException('Employee not found');

    const isAdmin = actor.role === Role.ADMIN;
    if (!isAdmin && !(await this.ownsEmployee(employeeId, actor))) {
      throw new ForbiddenException(
        'You can only see the documents of your own record',
      );
    }

    return this.listOf(
      employeeId,
      (documentId) => `/employees/${employeeId}/documents/${documentId}/file`,
      actor,
    );
  }

  /** The documents of the signed-in employee. */
  async listMine(actor: JwtPayload) {
    const employeeId = await this.ownEmployeeId(actor);
    if (!employeeId) throw new NotFoundException('Employee not found');

    return this.listOf(
      employeeId,
      (documentId) => `/documents/mine/${documentId}/file`,
      actor,
    );
  }

  async upload(
    employeeId: string,
    dto: UploadDocumentDto,
    file: UploadedDocument | undefined,
    actor: JwtPayload,
  ) {
    if (!file) throw new BadRequestException('Choose a file to upload');

    const employee = await this.employees.findById(employeeId);
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.isDeleted) {
      throw new BadRequestException('This employee is deactivated');
    }

    const demo = isDemoEmail(actor.email);
    const limits = limitsFor(demo);
    const problem = documentProblem(file, limits);
    if (problem) throw new BadRequestException(problem);

    // A demo visitor's files are swept after a day, whatever the nightly
    // rebuild does, so the disk cannot grow while a cron is down.
    if (demo) await this.sweepDemoDocuments();

    const count = await this.documentModel
      .countDocuments({ employeeId: employee._id })
      .exec();
    if (count >= limits.maxPerEmployee) {
      throw new BadRequestException(
        `An employee can have at most ${limits.maxPerEmployee} documents. Delete one first.`,
      );
    }

    if (demo) await this.assertDemoRoomLeft(file.size);

    const mimeType = sniffDocumentType(file.buffer)!;
    const storedName = storedNameFor(mimeType);
    const originalName = safeOriginalName(file.originalname);
    await this.storage.save(storedName, file.buffer);

    let created: StoredDocument;
    try {
      const [document] = await this.documentModel.create([
        {
          employeeId: employee._id,
          type: dto.type,
          title: dto.title ?? '',
          originalName,
          storedName,
          mimeType,
          sizeBytes: file.size,
          uploadedById: actor.id,
        },
      ]);
      created = document.toObject() as StoredDocument;
    } catch (error) {
      await this.storage.remove(storedName).catch(() => undefined);
      throw error;
    }

    await this.audit.recordBestEffort({
      action: AuditAction.DOCUMENT_UPLOADED,
      actor,
      targetId: employee._id,
      targetLabel: fullName(employee),
      changes: describeValues({
        document: originalName,
        type: dto.type,
        sizeKb: Math.round(file.size / 1024),
      }),
    });

    return {
      success: true,
      data: this.toView(
        created,
        `/employees/${employeeId}/documents/${String(created._id)}/file`,
        actor,
      ),
    };
  }

  /**
   * The demo's own housekeeping, run before every demo upload: anything older
   * than a day goes, rows and files. It is cheap because the demo is small, and
   * it means a broken cron cannot let the folder grow without limit.
   */
  private async sweepDemoDocuments() {
    const demoIds = await this.employees.demoEmployeeIds();
    if (demoIds.length === 0) return;

    const cutoff = new Date(Date.now() - DEMO_KEEP_HOURS * 3_600_000);
    const stale = await this.documentModel
      .find({ employeeId: { $in: demoIds }, createdAt: { $lt: cutoff } })
      .select('storedName')
      .lean()
      .exec();
    if (stale.length === 0) return;

    await this.documentModel
      .deleteMany({ _id: { $in: stale.map((document) => document._id) } })
      .exec();
    await Promise.all(
      stale.map((document) =>
        this.storage.remove(document.storedName).catch(() => undefined),
      ),
    );
  }

  /** Refuses a demo upload once the demo holds as much as it is allowed to. */
  private async assertDemoRoomLeft(incomingBytes: number) {
    const demoIds = await this.employees.demoEmployeeIds();
    const [totals] = await this.documentModel
      .aggregate<{ total: number }>([
        { $match: { employeeId: { $in: demoIds } } },
        { $group: { _id: null, total: { $sum: '$sizeBytes' } } },
      ])
      .exec();

    const used = totals?.total ?? 0;
    if (used + incomingBytes <= DEMO_MAX_TOTAL_BYTES) return;

    throw new BadRequestException(
      `The demo is holding its limit of ${megabytes(DEMO_MAX_TOTAL_BYTES)} of documents. Try again after the nightly reset, or delete a file first.`,
    );
  }

  /** An employee attaching a file to their own record. */
  async uploadForMine(
    dto: UploadDocumentDto,
    file: UploadedDocument | undefined,
    actor: JwtPayload,
  ) {
    const employeeId = await this.ownEmployeeId(actor);
    if (!employeeId) throw new NotFoundException('Employee not found');

    return this.upload(employeeId, dto, file, actor);
  }

  /** An employee removing a file they uploaded themselves. */
  async removeMine(documentId: string, actor: JwtPayload) {
    const employeeId = await this.ownEmployeeId(actor);
    if (!employeeId) throw new NotFoundException('Employee not found');

    const document = await this.documentModel
      .findOne({ _id: documentId, employeeId })
      .lean()
      .exec();
    if (!document) throw new NotFoundException('Document not found');

    if (String(document.uploadedById) !== String(actor.id)) {
      throw new ForbiddenException(
        'You can only delete a document you uploaded',
      );
    }

    return this.remove(employeeId, documentId, actor);
  }

  async fileForEmployee(
    employeeId: string,
    documentId: string,
    actor: JwtPayload,
  ): Promise<DocumentFile> {
    const isAdmin = actor.role === Role.ADMIN;
    if (!isAdmin && !(await this.ownsEmployee(employeeId, actor))) {
      throw new ForbiddenException(
        'You can only download the documents of your own record',
      );
    }

    return this.fileOf(employeeId, documentId);
  }

  async fileForMine(
    documentId: string,
    actor: JwtPayload,
  ): Promise<DocumentFile> {
    const employeeId = await this.ownEmployeeId(actor);
    if (!employeeId) throw new NotFoundException('Employee not found');

    return this.fileOf(employeeId, documentId);
  }

  async remove(employeeId: string, documentId: string, actor: JwtPayload) {
    if (isDemoEmail(actor.email)) {
      throw new BadRequestException('Documents cannot be deleted in the demo');
    }

    const employee = await this.employees.findById(employeeId);
    if (!employee) throw new NotFoundException('Employee not found');

    const document = await this.documentModel
      .findOne({ _id: documentId, employeeId: employee._id })
      .lean()
      .exec();
    if (!document) throw new NotFoundException('Document not found');

    await this.documentModel.deleteOne({ _id: document._id }).exec();
    try {
      await this.storage.remove(document.storedName);
    } catch (error) {
      this.logger.warn(
        `Document ${String(document._id)} was removed from the database but its file was not: ${String(error)}`,
      );
    }

    await this.audit.recordBestEffort({
      action: AuditAction.DOCUMENT_DELETED,
      actor,
      targetId: employee._id,
      targetLabel: fullName(employee),
      changes: describeValues({
        document: document.originalName,
        type: document.type,
      }),
    });

    return { success: true };
  }

  private async listOf(
    employeeId: string,
    downloadUrl: (documentId: string) => string,
    actor: JwtPayload,
  ): Promise<{ data: DocumentView[] }> {
    const documents = await this.documentModel
      .find({ employeeId })
      .sort({ createdAt: -1, _id: -1 })
      .lean()
      .exec();

    return {
      data: documents.map((document) =>
        this.toView(
          document as StoredDocument,
          downloadUrl(String(document._id)),
          actor,
        ),
      ),
    };
  }

  private async fileOf(
    employeeId: string,
    documentId: string,
  ): Promise<DocumentFile> {
    const document = await this.documentModel
      .findOne({ _id: documentId, employeeId })
      .lean()
      .exec();
    if (!document) throw new NotFoundException('Document not found');

    return {
      stream: await this.storage.open(document.storedName),
      name: document.originalName,
      mimeType: document.mimeType,
      sizeBytes: document.sizeBytes,
    };
  }

  private toView(
    document: StoredDocument,
    downloadUrl: string,
    actor: JwtPayload,
  ): DocumentView {
    return {
      id: String(document._id),
      employeeId: String(document.employeeId),
      type: document.type,
      title: document.title,
      name: document.originalName,
      mimeType: document.mimeType,
      sizeBytes: document.sizeBytes,
      createdAt: document.createdAt,
      downloadUrl,
      uploadedByMe: String(document.uploadedById) === String(actor.id),
    };
  }

  private async ownEmployeeId(actor: JwtPayload): Promise<string | null> {
    const employee = await this.employees.findByUserId(actor.id);
    return employee ? String(employee._id) : null;
  }

  private async ownsEmployee(employeeId: string, actor: JwtPayload) {
    const own = await this.ownEmployeeId(actor);
    return own !== null && own === employeeId;
  }
}
