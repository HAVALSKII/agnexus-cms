import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, resolve } from 'node:path';

import { MEDIA_STORAGE_DIRECTORY } from '../media.constants';

@Injectable()
export class LocalStorageService {
  private readonly rootDirectory = isAbsolute(MEDIA_STORAGE_DIRECTORY)
    ? resolve(MEDIA_STORAGE_DIRECTORY)
    : resolve(process.cwd(), MEDIA_STORAGE_DIRECTORY);

  async save(storageKey: string, buffer: Buffer): Promise<void> {
    const filePath = this.resolvePath(storageKey);

    try {
      await mkdir(dirname(filePath), { recursive: true });

      await writeFile(filePath, buffer, {
        flag: 'wx',
        mode: 0o600,
      });
    } catch {
      throw new InternalServerErrorException('Failed to save media file');
    }
  }

  async read(storageKey: string): Promise<Buffer> {
    const filePath = this.resolvePath(storageKey);

    try {
      return await readFile(filePath);
    } catch {
      throw new NotFoundException('Media file not found');
    }
  }

  async delete(storageKey: string): Promise<void> {
    const filePath = this.resolvePath(storageKey);

    try {
      await unlink(filePath);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        return;
      }

      throw new InternalServerErrorException('Failed to delete media file');
    }
  }

  private resolvePath(storageKey: string): string {
    if (
      !storageKey ||
      storageKey.includes('\\') ||
      storageKey.includes('..') ||
      storageKey.startsWith('/')
    ) {
      throw new InternalServerErrorException('Invalid storage key');
    }

    const filePath = resolve(this.rootDirectory, storageKey);

    if (
      filePath !== this.rootDirectory &&
      !filePath.startsWith(`${this.rootDirectory}/`) &&
      !filePath.startsWith(`${this.rootDirectory}\\`)
    ) {
      throw new InternalServerErrorException('Invalid storage path');
    }

    return filePath;
  }
}
