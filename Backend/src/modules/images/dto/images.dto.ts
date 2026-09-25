import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';

// Allowed image content types (Req 10.2).
export const ALLOWED_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedContentType = (typeof ALLOWED_CONTENT_TYPES)[number];

export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB (Req 10.3)
export const MAX_IMAGES_PER_LISTING = 10; // (Req 10.3)
export const UPLOAD_URL_TTL_SECONDS = 600; // 10 minutes (Req 10.1)
export const READ_URL_TTL_SECONDS = 3600; // 60 minutes (Req 10.9)

/** Request a presigned upload URL for a listing image (Req 10.1, 10.2). */
export class PresignUploadDto {
  @ApiProperty({
    example: 'image/jpeg',
    enum: ALLOWED_CONTENT_TYPES as unknown as string[],
    description:
      'MIME type of the image to upload. Must be one of image/jpeg, image/png, image/webp.',
  })
  @IsString()
  @IsIn(ALLOWED_CONTENT_TYPES as unknown as string[], {
    message: 'contentType must be one of image/jpeg, image/png, image/webp',
  })
  contentType!: AllowedContentType;
}

/** Confirm an uploaded object to bind it to the listing (Req 10.4). */
export class ConfirmUploadDto {
  @ApiProperty({
    example: 'clx9img1a2b3c4d5e6f7g8h9i',
    description: 'The imageId returned by the preceding `presign` request.',
  })
  @IsString()
  imageId!: string;
}
