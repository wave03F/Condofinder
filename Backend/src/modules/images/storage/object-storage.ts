/** Metadata returned by a HEAD on a stored object (Req 10.4). */
export interface StoredObjectHead {
  contentType: string | null;
  sizeBytes: number;
}

/**
 * Object storage abstraction over Cloudflare R2 (S3-compatible) (Req 10).
 * Abstracted behind an interface so the storage backend can be stubbed in tests
 * without network access.
 */
export interface ObjectStorage {
  /** Presigned PUT URL for uploading an object, expiring in <= ttlSeconds (Req 10.1). */
  presignUpload(key: string, contentType: string, ttlSeconds: number): Promise<string>;

  /** Presigned GET URL for reading a non-public object, expiring in <= ttlSeconds (Req 10.9). */
  presignDownload(key: string, ttlSeconds: number): Promise<string>;

  /** HEAD an object to verify existence, content-type, and size (Req 10.4). Null if absent. */
  headObject(key: string): Promise<StoredObjectHead | null>;

  /** Deletes an object (used by cleanup/delete queue) (Req 10.6, 10.7). */
  deleteObject(key: string): Promise<void>;
}

export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');
