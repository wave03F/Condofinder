import { ObjectStorage, StoredObjectHead } from './object-storage';

/**
 * In-memory ObjectStorage stub for tests. Simulates an upload by letting the
 * test register an object's head via `putObject` before confirm is called.
 */
export class InMemoryStorage implements ObjectStorage {
  private objects = new Map<string, StoredObjectHead>();
  presignedUploads: { key: string; contentType: string; ttl: number }[] = [];
  presignedDownloads: { key: string; ttl: number }[] = [];

  /** Test helper: simulate a completed client-side upload. */
  putObject(key: string, head: StoredObjectHead): void {
    this.objects.set(key, head);
  }

  async presignUpload(key: string, contentType: string, ttlSeconds: number): Promise<string> {
    this.presignedUploads.push({ key, contentType, ttl: ttlSeconds });
    return `https://stub.upload/${encodeURIComponent(key)}?ttl=${ttlSeconds}`;
  }

  async presignDownload(key: string, ttlSeconds: number): Promise<string> {
    this.presignedDownloads.push({ key, ttl: ttlSeconds });
    return `https://stub.download/${encodeURIComponent(key)}?ttl=${ttlSeconds}`;
  }

  async headObject(key: string): Promise<StoredObjectHead | null> {
    return this.objects.get(key) ?? null;
  }

  async deleteObject(key: string): Promise<void> {
    this.objects.delete(key);
  }
}
