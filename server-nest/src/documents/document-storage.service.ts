import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Readable } from 'stream';
import type { Model } from 'mongoose';
import { isStoredName } from './document-rules.js';
import { DocumentFile } from './schemas/document-file.schema.js';

/**
 * Employee documents are kept in MongoDB, in a collection of their own, under
 * names this service generates. Nothing about the uploaded name or path is
 * trusted, and the bytes never sit on the employee document rows, so listing
 * documents stays cheap.
 */
@Injectable()
export class DocumentStorageService {
  constructor(
    @InjectModel(DocumentFile.name)
    private readonly files: Model<DocumentFile>,
  ) {}

  async save(storedName: string, buffer: Buffer) {
    await this.files.create({ name: this.nameOf(storedName), data: buffer });
  }

  async open(storedName: string): Promise<Readable> {
    const file = await this.files
      .findOne({ name: this.nameOf(storedName) })
      .select('data')
      .exec();

    if (!file) {
      throw new NotFoundException('The file for this document is gone');
    }

    return Readable.from([file.data]);
  }

  async remove(storedName: string) {
    await this.files.deleteOne({ name: this.nameOf(storedName) }).exec();
  }

  private nameOf(storedName: string) {
    if (!isStoredName(storedName)) {
      throw new Error(
        `Refusing to touch an unexpected file name: ${storedName}`,
      );
    }
    return storedName;
  }
}
