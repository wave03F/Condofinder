import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { THROTTLE_MUTATION } from '../../common/throttler/throttler-config.service';
import { BEARER_AUTH } from '../../common/swagger/setup-swagger';
import {
  ApiAuthErrors,
  ApiNotFound,
  ApiUnprocessable,
} from '../../common/swagger/api-error-responses.decorator';
import { ConfirmUploadDto, PresignUploadDto } from './dto/images.dto';
import { ImagesService } from './images.service';

/**
 * Listing image endpoints (Req 10). Upload uses presigned R2 URLs so file bytes
 * never pass through the API (keeps JSON body <= 1MB, Req 16.7). All mutations
 * require the owning agent; read URLs require authentication (Req 10.9).
 */
@ApiTags('Images')
@ApiBearerAuth(BEARER_AUTH)
@ApiAuthErrors()
@Controller('listings/:listingId/images')
@Throttle({ [THROTTLE_MUTATION]: {} })
@SkipThrottle({ auth: true, search: true, chat: true })
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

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
  @SkipThrottle()
  @ApiOperation({
    summary: 'Get a presigned read URL for an image',
    description:
      'Returns a short-lived (<= 60m) presigned download URL for a bound image. Requires authentication.',
  })
  @ApiResponse({ status: 200, description: 'Presigned read URL.' })
  @ApiNotFound()
  async readUrl(@Param('listingId') listingId: string, @Param('imageId') imageId: string) {
    return this.images.getReadUrl(listingId, imageId);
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
