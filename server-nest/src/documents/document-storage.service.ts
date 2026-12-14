import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream, type ReadStream } from 'fs';
import { mkdir, rm, writeFile } from 'fs/promises';
import path from 'path';
import { isStoredName } from './document-rules.js';

/**
 * Employee documents live on disk, outside anything the web app serves, under
 * names this service generates. Nothing about the uploaded name or path is
 * trusted, and the folder is created on first use.
 */
@Injectable()
export class DocumentStorageService {
  private readonly root: string;

  constructor(config: ConfigService) {
    this.root = path.resolve(
      config.get<string>('DOCUMENTS_DIR') ?? 'var/documents',
    );
  }

  get folder() {
    return this.root;
  }

  async save(storedName: string, buffer: Buffer) {
    await mkdir(this.root, { recursive: true });
    await writeFile(this.pathOf(storedName), buffer, {
      mode: 0o600,
      flag: 'wx',
    });
  }

  open(storedName: string): ReadStream {
    return createReadStream(this.pathOf(storedName));
  }

  async remove(storedName: string) {
    await rm(this.pathOf(storedName), { force: true });
  }

  private pathOf(storedName: string) {
    if (!isStoredName(storedName)) {
      throw new Error(`Refusing to touch an unexpected file name: ${storedName}`);
    }
    return path.join(this.root, storedName);
  }
}
