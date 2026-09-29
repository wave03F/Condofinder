import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../../common/config/app-config.service';
import { ObjectStorage, StoredObjectHead } from './object-storage';

/**
 * S3-compatible object storage (Cloudflare R2, AWS S3, or MinIO) using the AWS
 * SDK v3 (Req 10). Behavior is tuned via env: S3_REGION (R2='auto', S3=real
 * region, MinIO=us-east-1) and S3_FORCE_PATH_STYLE (true for MinIO).
 * Credentials come from environment configuration (Req 17.2).
 */
@Injectable()
export class R2Storage implements ObjectStorage {
  private readonly logger = new Logger(R2Storage.name);
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(private readonly config: AppConfigService) {
    const r2 = this.config.r2;
    this.bucket = r2.bucket;
    this.client = new S3Client({
      region: r2.region || 'auto',
      endpoint: r2.endpoint || undefined,
      forcePathStyle: r2.forcePathStyle,
      credentials: {
        accessKeyId: r2.accessKeyId,
        secretAccessKey: r2.secretAccessKey,
      },
    });
  }

  async presignUpload(key: string, contentType: string, ttlSeconds: number): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(this.client, command, { expiresIn: ttlSeconds });
  }

  async presignDownload(key: string, ttlSeconds: number): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.client, command, { expiresIn: ttlSeconds });
  }

  async headObject(key: string): Promise<StoredObjectHead | null> {
    try {
      const res = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return {
        contentType: res.ContentType ?? null,
        sizeBytes: Number(res.ContentLength ?? 0),
      };
    } catch (err) {
      // Missing object or access error -> treat as absent for confirm logic.
      this.logger.debug(`headObject(${key}) failed: ${(err as Error).message}`);
      return null;
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
