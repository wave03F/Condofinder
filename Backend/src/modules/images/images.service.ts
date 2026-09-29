import { Inject, Injectable } from '@nestjs/common';
import { ImageStatus, ListingStatus, Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  ALLOWED_CONTENT_TYPES,
  AllowedContentType,
  MAX_FILE_BYTES,
  MAX_IMAGES_PER_LISTING,
  READ_URL_TTL_SECONDS,
  UPLOAD_URL_TTL_SECONDS,
} from './dto/images.dto';
import { OBJECT_STORAGE, ObjectStorage } from './storage/object-storage';
import { QuotaService } from '../quota/quota.service';

export interface PresignResult {
  imageId: string;
  objectKey: string;
  uploadUrl: string;
  expiresInSeconds: number;
}

/**
 * Image upload/confirm lifecycle backed by Cloudflare R2 (Req 10). File content
 * lives in R2; only the object key and metadata are stored in PostgreSQL
 * (Req 10.10).
 */
@Injectable()
export class ImagesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly quota: QuotaService,
  ) {}

  /** Loads a listing owned by the agent or throws 404 (Req 5.3, 10.1). */
  private async getOwnedListingOrThrow(listingId: string, agentId: string) {
    const listing = await this.prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.agentId !== agentId) {
      throw AppError.notFound('Listing not found'); // do not reveal others' listings
    }
    return listing;
  }

  /** Counts images that occupy a slot (pending or bound) for a listing. */
  private async slotCount(listingId: string): Promise<number> {
    return this.prisma.listingImage.count({
      where: { listingId, status: { in: [ImageStatus.PENDING, ImageStatus.BOUND] } },
    });
  }

  /**
   * Issues a presigned upload URL (<= 10 min) for an owned listing, enforcing
   * allowed content types and the 10-image cap (Req 10.1, 10.2, 10.3).
   */
  async presignUpload(
    listingId: string,
    agentId: string,
    contentType: AllowedContentType,
  ): Promise<PresignResult> {
    await this.getOwnedListingOrThrow(listingId, agentId);

    // Suspend new uploads when storage is near/over the quota (Req 10.8, 19.9).
    await this.quota.assertPresignAllowed();

    if (!ALLOWED_CONTENT_TYPES.includes(contentType)) {
      throw AppError.validation('Validation failed', {
        contentType: 'unsupported content type',
      });
    }

    const count = await this.slotCount(listingId);
    if (count >= MAX_IMAGES_PER_LISTING) {
      throw AppError.unprocessable(`A listing may have at most ${MAX_IMAGES_PER_LISTING} images`, {
        images: 'image limit reached',
      }); // Req 10.3
    }

    const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
    const objectKey = `listings/${listingId}/${randomUUID()}.${ext}`;

    // Record a PENDING image occupying a slot until confirmed or cleaned up.
    const image = await this.prisma.listingImage.create({
      data: {
        listingId,
        objectKey,
        contentType,
        sizeBytes: 0,
        status: ImageStatus.PENDING,
      },
    });

    const uploadUrl = await this.storage.presignUpload(
      objectKey,
      contentType,
      UPLOAD_URL_TTL_SECONDS,
    );

    return {
      imageId: image.id,
      objectKey,
      uploadUrl,
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    };
  }

  /**
   * Confirms an uploaded object: HEADs R2 to verify content-type, size, and key,
   * then binds it to the listing. Fails with 422 if it does not meet type/size
   * requirements (Req 10.4, 10.5).
   */
  async confirmUpload(listingId: string, agentId: string, imageId: string) {
    await this.getOwnedListingOrThrow(listingId, agentId);

    const image = await this.prisma.listingImage.findUnique({ where: { id: imageId } });
    if (!image || image.listingId !== listingId) {
      throw AppError.notFound('Image not found');
    }
    if (image.status === ImageStatus.BOUND) {
      return image; // idempotent
    }
    if (image.status !== ImageStatus.PENDING) {
      throw AppError.unprocessable('Image is not in a bindable state', {
        image: `unexpected status ${image.status}`,
      });
    }

    // Verify the uploaded object in storage (Req 10.4).
    const head = await this.storage.headObject(image.objectKey);
    if (!head) {
      throw AppError.unprocessable('Uploaded object was not found', {
        object: 'object missing in storage',
      });
    }

    const fieldErrors: Record<string, string> = {};
    if (
      !head.contentType ||
      !ALLOWED_CONTENT_TYPES.includes(head.contentType as AllowedContentType)
    ) {
      fieldErrors.contentType = 'stored object has an unsupported content type';
    }
    if (head.sizeBytes <= 0 || head.sizeBytes > MAX_FILE_BYTES) {
      fieldErrors.size = `file must be between 1 byte and ${MAX_FILE_BYTES} bytes`;
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw AppError.unprocessable('Uploaded object failed validation', fieldErrors); // Req 10.5
    }

    const bound = await this.prisma.listingImage.update({
      where: { id: image.id },
      data: {
        status: ImageStatus.BOUND,
        contentType: head.contentType as string,
        sizeBytes: head.sizeBytes,
        boundAt: new Date(),
      },
    });
    // Update the storage quota to reflect the newly stored bytes (Req 19.8).
    await this.quota.recomputeR2Usage().catch(() => undefined);
    return bound;
  }

  /**
   * Returns a presigned read URL (<= 60 min) for a bound image (Req 10.9).
   *
   * Visibility mirrors the listing-read rule (Req 6.12): images of an APPROVED
   * listing are public, while images of a DRAFT/PENDING_REVIEW/REJECTED/ARCHIVED
   * listing are visible only to the owning agent or an admin. Anything else is
   * 404 so unpublished images never leak and their existence is not revealed
   * (Req 16.5). `caller` is null for anonymous requests.
   */
  async getReadUrl(
    listingId: string,
    imageId: string,
    caller: { id: string; role: Role } | null,
  ): Promise<{ url: string; expiresInSeconds: number }> {
    const image = await this.prisma.listingImage.findUnique({
      where: { id: imageId },
      include: { listing: { select: { status: true, agentId: true } } },
    });
    if (!image || image.listingId !== listingId || image.status !== ImageStatus.BOUND) {
      throw AppError.notFound('Image not found');
    }

    const listing = image.listing;
    const isPublished = listing?.status === ListingStatus.APPROVED;
    const isOwner = caller?.role === Role.AGENT && caller.id === listing?.agentId;
    const isAdmin = caller?.role === Role.ADMIN;
    if (!isPublished && !isOwner && !isAdmin) {
      throw AppError.notFound('Image not found'); // Req 6.12, 16.5
    }

    const url = await this.storage.presignDownload(image.objectKey, READ_URL_TTL_SECONDS);
    return { url, expiresInSeconds: READ_URL_TTL_SECONDS };
  }

  /**
   * Removes an image association from an owned listing and queues the object for
   * deletion (Req 10.6). The relation is removed immediately; the object is
   * purged by the cleanup job (Task 17).
   */
  async deleteImage(listingId: string, agentId: string, imageId: string): Promise<void> {
    await this.getOwnedListingOrThrow(listingId, agentId);
    const image = await this.prisma.listingImage.findUnique({ where: { id: imageId } });
    if (!image || image.listingId !== listingId) {
      throw AppError.notFound('Image not found');
    }
    // Detach from the listing immediately and queue object deletion (Req 10.6).
    await this.prisma.listingImage.update({
      where: { id: image.id },
      data: { listingId: null, status: ImageStatus.DELETE_QUEUED },
    });
  }
}
