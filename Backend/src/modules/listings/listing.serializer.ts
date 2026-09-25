import { Listing, ListingImage, ListingAmenity, Amenity, ListingStatus } from '@prisma/client';

type ListingWithRelations = Listing & {
  images: ListingImage[];
  amenities: (ListingAmenity & { amenity: Amenity })[];
};

/** Full listing view for the owner/admin (includes moderation fields). */
export function serializeListingFull(listing: ListingWithRelations) {
  return {
    id: listing.id,
    agentId: listing.agentId,
    projectName: listing.projectName,
    title: listing.title,
    description: listing.description,
    propertyType: listing.propertyType,
    price: listing.price,
    areaSqm: Number(listing.areaSqm),
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    floor: listing.floor,
    address: listing.address,
    district: listing.district,
    subdistrict: listing.subdistrict,
    latitude: listing.latitude,
    longitude: listing.longitude,
    status: listing.status,
    rejectionReason: listing.rejectionReason,
    approvedAt: listing.approvedAt ? listing.approvedAt.toISOString() : null,
    amenityCodes: listing.amenities.map((a) => a.amenity.code),
    images: listing.images
      .filter((i) => i.status === 'BOUND')
      .map((i) => ({ id: i.id, objectKey: i.objectKey, isPrimary: i.isPrimary })),
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
  };
}

/** Public listing view (only meaningful for APPROVED listings) (Req 6.12). */
export function serializeListingPublic(listing: ListingWithRelations) {
  const full = serializeListingFull(listing);
  // Public view omits moderation-only fields.
  delete (full as Partial<typeof full>).rejectionReason;
  return full;
}

export function isApproved(listing: Listing): boolean {
  return listing.status === ListingStatus.APPROVED;
}
