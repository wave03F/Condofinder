import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { THROTTLE_MUTATION } from '../../common/throttler/throttler-config.service';
import { BEARER_AUTH } from '../../common/swagger/setup-swagger';
import {
  ApiAuthErrors,
  ApiNotFound,
  ApiUnprocessable,
} from '../../common/swagger/api-error-responses.decorator';
import { TokenService } from '../auth/token.service';
import { ConfirmUploadDto, PresignUploadDto } from './dto/images.dto';
import { ImagesService } from './images.service';

/**
 * Listing image endpoints (Req 10). Upload uses presigned R2 URLs so file bytes
 * never pass through the API (keeps JSON body <= 1MB, Req 16.7). All mutations
 * require the owning agent. The read-URL endpoint is public for images of an
 * APPROVED listing, and additionally serves the owning agent or an admin for
 * unpublished listings via an optional Bearer token (Req 10.9, 6.12).
 */
@ApiTags('Images')
@ApiBearerAuth(BEARER_AUTH)
@ApiAuthErrors()
@Controller('listings/:listingId/images')
@Throttle({ [THROTTLE_MUTATION]: {} })
@SkipThrottle({ auth: true, search: true, chat: true })
export class ImagesController {
  constructor(
    private readonly images: ImagesService,
    private readonly tokens: TokenService,
  ) {}

  @Post('presign')
  @Roles(Role.AGENT)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Request a presigned upload URL (agent)',
    description:
      'Creates a pending image record and returns a short-lived (<= 10m) presigned R2 PUT URL. Upload the file bytes directly to R2, then call `confirm`. Returns 507 if the storage quota is (nearly) exceeded.',
  })
  @ApiResponse({ status: 201, description: 'Presigned upload URL created (image status PENDING).' })
  @ApiNotFound()
  @ApiUnprocessable()
  async presign(
    @CurrentUser('id') agentId: string,
    @Param('listingId') listingId: string,
    @Body() dto: PresignUploadDto,
  ) {
    return this.images.presignUpload(listingId, agentId, dto.contentType);
  }

  @Post('confirm')
  @Roles(Role.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirm an uploaded image (agent)',
    description:
      'Verifies the uploaded object in R2 (content type and size) and binds it to the listing. Returns 422 if the object is missing or its type/size is invalid.',
  })
  @ApiResponse({ status: 200, description: 'Image confirmed and bound (status BOUND).' })
  @ApiNotFound()
  @ApiUnprocessable()
  async confirm(
    @CurrentUser('id') agentId: string,
    @Param('listingId') listingId: string,
    @Body() dto: ConfirmUploadDto,
  ) {
    const image = await this.images.confirmUpload(listingId, agentId, dto.imageId);
    return { id: image.id, objectKey: image.objectKey, status: image.status };
  }

  @Get(':imageId/url')
  @Public()
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get a presigned read URL for an image',
    description:
      'Returns a short-lived (<= 60m) presigned download URL for a bound image. No authentication is required when the image belongs to an APPROVED listing. For an unpublished listing (draft/pending/rejected/archived) a Bearer token is required and only the owning agent or an admin may read it; everyone else receives 404.',
  })
  @ApiResponse({ status: 200, description: 'Presigned read URL.' })
  @ApiNotFound()
  async readUrl(
    @Param('listingId') listingId: string,
    @Param('imageId') imageId: string,
    @Req() req: Request,
  ) {
    return this.images.getReadUrl(listingId, imageId, await this.optionalCaller(req));
  }

  /**
   * Resolves an optional Bearer token so the owning agent/admin can read images
   * of their unpublished listings on this @Public() route. Invalid or missing
   * tokens resolve to null (anonymous) rather than 401.
   */
  private async optionalCaller(req: Request): Promise<{ id: string; role: Role } | null> {
    const header = req.headers.authorization;
    if (typeof header !== 'string') return null;
    const [scheme, value] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !value) return null;
    try {
      const user = await this.tokens.verifyAccessToken(value.trim());
      return { id: user.id, role: user.role };
    } catch {
      return null;
    }
  }

  @Delete(':imageId')
  @Roles(Role.AGENT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a listing image (agent)',
    description:
      "Removes an image from the owning agent's listing and queues the R2 object for deletion.",
  })
  @ApiResponse({ status: 204, description: 'Image deleted.' })
  @ApiNotFound()
  async remove(
    @CurrentUser('id') agentId: string,
    @Param('listingId') listingId: string,
    @Param('imageId') imageId: string,
  ): Promise<void> {
    await this.images.deleteImage(listingId, agentId, imageId);
  }
}
