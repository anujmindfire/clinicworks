import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  IStorageService,
  SaveFileOptions,
  StoredFileResult,
} from '@clinicworks/shared/types';
import { AppError } from '@clinicworks/shared/utils';

export class LocalStorageService implements IStorageService {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  public getProviderName = (): string => 'local-filesystem';

  private resolveSafePath = (relativePath: string): string => {
    const resolved = path.resolve(this.baseDir, relativePath);
    if (!resolved.startsWith(this.baseDir + path.sep) && resolved !== this.baseDir) {
      throw new AppError('Invalid storage path detected', 400, 'INVALID_STORAGE_PATH');
    }
    return resolved;
  };

  public saveFile = async (buffer: Buffer, options: SaveFileOptions): Promise<StoredFileResult> => {
    await fs.mkdir(this.baseDir, { recursive: true });
    const safeExtension =
      path.extname(options.originalFilename).toLowerCase() === '.pdf' ? '.pdf' : '.pdf';
    const relativeKey = `${options.documentId}${safeExtension}`;
    const targetPath = this.resolveSafePath(relativeKey);

    await fs.writeFile(targetPath, buffer);
    return {
      filePath: relativeKey,
      size: buffer.byteLength,
    };
  };

  public getFile = async (filePath: string): Promise<Buffer> => {
    const targetPath = this.resolveSafePath(filePath);
    try {
      return await fs.readFile(targetPath);
    } catch {
      throw new AppError(
        'Original uploaded document could not be retrieved from storage',
        500,
        'STORAGE_READ_FAILED',
      );
    }
  };

  public deleteFile = async (filePath: string): Promise<void> => {
    const targetPath = this.resolveSafePath(filePath);
    await fs.rm(targetPath, { force: true });
  };

  public exists = async (filePath: string): Promise<boolean> => {
    const targetPath = this.resolveSafePath(filePath);
    try {
      await fs.access(targetPath);
      return true;
    } catch {
      return false;
    }
  };
}
