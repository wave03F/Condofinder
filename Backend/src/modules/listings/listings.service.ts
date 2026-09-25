import { Injectable } from '@nestjs/common';
import { ListingStatus, Prisma, Role } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { OperationalLogService } from '../../common/logging/operational-log.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateListingDto, UpdateListingDto } from './dto/listing.dto';

// Fields whose edit on an APPROVED listing re-triggers review (Req 6.10).
const PUBLISHED_FIELDS: (keyof UpdateListingDto)[] = [
  'projectName',
  'title',
  'description',
  'propertyType',
  'price',
  'areaSqm',
  'bedrooms',
  'bathrooms',
  'floor',
  'address',
  'district',
  'subdistrict',
  'latitude',
  'longitude',
  'amenityCodes',
];

const listingInclude = {
  images: true,
  amenities: { include: { amenity: true } },
} satisfies Prisma.ListingInclude;

/**
 * Listing lifecycle and moderation (Req 6, 18).
 *
 * State machine:
 *   create -> DRAFT
 *   DRAFT|REJECTED --submit(fields+>=1 image)--> PENDING_REVIEW
 *   PENDING_REVIEW --approve--> APPROVED
 *   PENDING_REVIEW --reject(reason)--> REJECTED
 *   APPROVED --edit published fields--> PENDING_REVIEW
 *   any --archive--> ARCHIVED
 * Only APPROVED listings are visible on public endpoints (Req 6.12).
 */
@Injectable()
export class ListingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly opLog: OperationalLogService,
  ) {}

  /** Resolves amenity codes to ids, rejecting unknown codes (Req 6.2). */
  private async resolveAmenityIds(codes: string[] | undefined): Promise<string[]> {
    if (!codes || codes.length === 0) {
      return [];
    }
    const amenities = await this.prisma.amenity.findMany({ where: { code: { in: codes } } });
    if (amenities.length !== codes.length) {
      const found = new Set(amenities.map((a) => a.code));
      const unknown = codes.filter((c) => !found.has(c));
      throw AppError.validation('Validation failed', {
        amenityCodes: `unknown amenity codes: ${unknown.join(', ')}`,
      });
    }
    return amenities.map((a) => a.id);
  }

  /** Creates a DRAFT listing owned by the agent (Req 6.1, 6.2). */
  async create(agentId: string, dto: CreateListingDto) {
    const amenityIds = await this.resolveAmenityIds(dto.amenityCodes);

    const listing = await this.prisma.listing.create({
      data: {
        agentId,
        projectName: dto.projectName,
        title: dto.title,
        description: dto.description,
        propertyType: dto.propertyType,
        price: dto.price,
        areaSqm: new Prisma.Decimal(dto.areaSqm),
        pricePerSqm: dto.areaSqm > 0 ? dto.price / dto.areaSqm : 0,
        bedrooms: dto.bedrooms,
        bathrooms: dto.bathrooms,
        floor: dto.floor ?? null,
        address: dto.address,
        district: dto.district,
        subdistrict: dto.subdistrict,
        latitude: dto.latitude,
        longitude: dto.longitude,
        status: ListingStatus.DRAFT, // Req 6.1
        amenities: { create: amenityIds.map((amenityId) => ({ amenityId })) },
      },
      include: listingInclude,
    });
    return listing;
  }

  /** Loads a listing owned by the agent or throws 404/403 (Req 5.3). */
  private async getOwnedOrThrow(listingId: string, agentId: string) {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      include: listingInclude,
    });
    if (!listing) {
      throw AppError.notFound('Listing not found');
    }
    if (listing.agentId !== agentId) {
      // Do not reveal existence of others' listings (Req 5.3, 16.5).
      throw AppError.notFound('Listing not found');
    }
    return listing;
  }

  /**
   * Updates a listing owned by the agent. Editing published fields of an
   * APPROVED listing sends it back to PENDING_REVIEW (Req 6.10).
   */
  async update(listingId: string, agentId: string, dto: UpdateListingDto) {
    const listing = await this.getOwnedOrThrow(listingId, agentId);

    if (listing.status === ListingStatus.ARCHIVED) {
      throw AppError.conflict('Archived listings cannot be edited');
    }

    const amenityProvided = dto.amenityCodes !== undefined;
    const amenityIds = amenityProvided ? await this.resolveAmenityIds(dto.amenityCodes) : [];

    const editsPublishedField = PUBLISHED_FIELDS.some((f) => dto[f] !== undefined);
    const nextStatus =
      listing.status === ListingStatus.APPROVED && editsPublishedField
        ? ListingStatus.PENDING_REVIEW // Req 6.10
        : listing.status;

    // Recompute the maintained pricePerSqm when price or area changes (Req 7.8).
    const nextPrice = dto.price ?? listing.price;
    const nextArea = dto.areaSqm ?? Number(listing.areaSqm);
    const priceOrAreaChanged = dto.price !== undefined || dto.areaSqm !== undefined;

    const data: Prisma.ListingUpdateInput = {
      ...(dto.projectName !== undefined && { projectName: dto.projectName }),
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.propertyType !== undefined && { propertyType: dto.propertyType }),
      ...(dto.price !== undefined && { price: dto.price }),
      ...(dto.areaSqm !== undefined && { areaSqm: new Prisma.Decimal(dto.areaSqm) }),
      ...(priceOrAreaChanged && { pricePerSqm: nextArea > 0 ? nextPrice / nextArea : 0 }),
      ...(dto.bedrooms !== undefined && { bedrooms: dto.bedrooms }),
      ...(dto.bathrooms !== undefined && { bathrooms: dto.bathrooms }),
      ...(dto.floor !== undefined && { floor: dto.floor }),
      ...(dto.address !== undefined && { address: dto.address }),
      ...(dto.district !== undefined && { district: dto.district }),
      ...(dto.subdistrict !== undefined && { subdistrict: dto.subdistrict }),
      ...(dto.latitude !== undefined && { latitude: dto.latitude }),
      ...(dto.longitude !== undefined && { longitude: dto.longitude }),
      status: nextStatus,
    };

    // Replace amenities only when provided.
    if (amenityProvided) {
      await this.prisma.listingAmenity.deleteMany({ where: { listingId } });
    }

    const updated = await this.prisma.listing.update({
      where: { id: listingId },
      data: {
        ...data,
        ...(amenityProvided && {
          amenities: { create: amenityIds.map((amenityId) => ({ amenityId })) },
        }),
      },
      include: listingInclude,
    });
    return updated;
  }

  /**
   * Submits a DRAFT or REJECTED listing for review. Requires the mandatory
   * fields and at least one bound image, else 422 (Req 6.6, 6.7).
   */
  async submitForReview(listingId: string, agentId: string) {
    const listing = await this.getOwnedOrThrow(listingId, agentId);

    if (listing.status !== ListingStatus.DRAFT && listing.status !== ListingStatus.REJECTED) {
      throw AppError.conflict(
        `Only draft or rejected listings can be submitted (current: ${listing.status})`,
      );
    }

    // Validate mandatory fields + at least one image (Req 6.7).
    const fieldErrors: Record<string, string> = {};
    if (!listing.title?.trim()) fieldErrors.title = 'title is required';
    if (listing.price === null || listing.price === undefined)
      fieldErrors.price = 'price is required';
    if (!listing.areaSqm) fieldErrors.areaSqm = 'areaSqm is required';
    if (!listing.address?.trim()) fieldErrors.address = 'address is required';
    if (listing.latitude === null || listing.longitude === null) {
      fieldErrors.coordinates = 'coordinates are required';
    }
    const boundImages = listing.images.filter((i) => i.status === 'BOUND');
    if (boundImages.length < 1) {
      fieldErrors.images = 'at least one image is required';
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw AppError.unprocessable('Listing is not ready for review', fieldErrors); // Req 6.7
    }

    const updated = await this.prisma.listing.update({
      where: { id: listingId },
      data: { status: ListingStatus.PENDING_REVIEW, rejectionReason: null }, // Req 6.6
      include: listingInclude,
    });
    return updated;
  }

  /** Archives an owned listing (Req 6.11). Data is retained for admin tasks. */
  async archive(listingId: string, agentId: string) {
    const listing = await this.getOwnedOrThrow(listingId, agentId);
    const updated = await this.prisma.listing.update({
      where: { id: listing.id },
      data: { status: ListingStatus.ARCHIVED }, // Req 6.11
      include: listingInclude,
    });
    return updated;
  }

  // ── Admin moderation (Req 6.8, 6.9) ────────────────────────

  private async getByIdOrThrow(listingId: string) {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      include: listingInclude,
    });
    if (!listing) {
      throw AppError.notFound('Listing not found');
    }
    return listing;
  }

  /** Admin approves a PENDING_REVIEW listing (Req 6.8). */
  async approve(listingId: string, adminId: string) {
    const listing = await this.getByIdOrThrow(listingId);
    if (listing.status !== ListingStatus.PENDING_REVIEW) {
      throw AppError.conflict(`Only pending listings can be approved (current: ${listing.status})`);
    }
    const updated = await this.prisma.listing.update({
      where: { id: listingId },
      data: {
        status: ListingStatus.APPROVED,
        approvedById: adminId,
        approvedAt: new Date(),
        rejectionReason: null,
      },
      include: listingInclude,
    });
    await this.opLog.record({
      actorId: adminId,
      targetId: listingId,
      action: 'LISTING_APPROVE',
    }); // Req 15.7
    return updated;
  }

  /** Admin rejects a PENDING_REVIEW listing with a reason (Req 6.9). */
  async reject(listingId: string, adminId: string, reason: string) {
    const listing = await this.getByIdOrThrow(listingId);
    if (listing.status !== ListingStatus.PENDING_REVIEW) {
      throw AppError.conflict(`Only pending listings can be rejected (current: ${listing.status})`);
    }
    const updated = await this.prisma.listing.update({
      where: { id: listingId },
      data: { status: ListingStatus.REJECTED, rejectionReason: reason },
      include: listingInclude,
    });
    await this.opLog.record({
      actorId: adminId,
      targetId: listingId,
      action: 'LISTING_REJECT',
      reason,
    }); // Req 15.7
    return updated;
  }

  // ── Reads ──────────────────────────────────────────────────

  /**
   * Gets a listing for a caller. Public/user callers see only APPROVED; the
   * owning agent and admins can see any status (Req 6.12, 5.3). Hidden listings
   * return 404 to avoid revealing their existence (Req 16.5).
   */
  async getForCaller(listingId: string, caller: { id: string; role: Role } | null) {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      include: listingInclude,
    });
    if (!listing) {
      throw AppError.notFound('Listing not found');
    }

    const isOwner = caller?.role === Role.AGENT && caller.id === listing.agentId;
    const isAdmin = caller?.role === Role.ADMIN;
    if (listing.status !== ListingStatus.APPROVED && !isOwner && !isAdmin) {
      throw AppError.notFound('Listing not found'); // Req 6.12, 16.5
    }
    return listing;
  }

  /** Lists the agent's own listings (any status) (Req 5.3). */
  async listOwn(agentId: string) {
    return this.prisma.listing.findMany({
      where: { agentId },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      include: listingInclude,
    });
  }
}
