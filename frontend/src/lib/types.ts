// API types mirroring the NestJS backend response shapes (see Backend/src/modules/*).
// All endpoints are served under the `/api` prefix (Backend main.ts setGlobalPrefix('api')).

/** Canonical error body returned by the backend GlobalExceptionFilter. */
export interface ApiErrorBody {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
  requestId?: string;
  timestamp?: string;
}

/** Cursor-paginated envelope (Backend common/pagination/cursor). */
export interface PaginatedResult<T> {
  items: T[];
  pageSize: number;
  nextCursor: string | null;
  total: number;
  totalKind: "exact" | "estimate" | string;
}

/** Public listing view (serializeListingPublic). */
export interface Listing {
  id: string;
  agentId: string;
  projectName: string;
  title: string;
  description: string;
  propertyType: string;
  price: number;
  areaSqm: number;
  bedrooms: number;
  bathrooms: number;
  floor: number | null;
  address: string | null;
  district: string | null;
  subdistrict: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
  approvedAt: string | null;
  amenityCodes: string[];
  images: ListingImageRef[];
  createdAt: string;
  updatedAt: string;
}

export interface ListingImageRef {
  id: string;
  objectKey: string;
  isPrimary: boolean;
}

/** Result ordering options (Backend search.dto SearchSort). */
export type SearchSort =
  | "updated_desc"
  | "price_asc"
  | "price_desc"
  | "price_per_sqm_asc"
  | "price_per_sqm_desc";

export type AmenityMatchMode = "all" | "any";

/** Query params for GET /search/listings. */
export interface SearchListingsQuery {
  q?: string;
  priceMin?: number;
  priceMax?: number;
  propertyType?: string;
  areaMin?: number;
  areaMax?: number;
  bedrooms?: number;
  bathrooms?: number;
  amenities?: string[];
  amenityMode?: AmenityMatchMode;
  sort?: SearchSort;
  cursor?: string;
  pageSize?: number;
}

/** GET /map response (Backend map.service). */
export interface MapPin {
  type: "pin";
  id: string;
  latitude: number;
  longitude: number;
  price: number;
  title: string;
  primaryImageKey: string | null;
  propertyType: string;
}

export interface MapCluster {
  type: "cluster";
  count: number;
  centroidLat: number;
  centroidLng: number;
}

export interface MapResponse {
  mode: "pins" | "clusters";
  total: number;
  items: (MapPin | MapCluster)[];
}

export interface MapBoundsQuery {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
  priceMin?: number;
  priceMax?: number;
  propertyType?: string;
  areaMin?: number;
  areaMax?: number;
  bedrooms?: number;
  bathrooms?: number;
  amenities?: string[];
  amenityMode?: AmenityMatchMode;
}

/** GET /search/radius row (Backend spatial.service RadiusRow). */
export interface RadiusRow {
  id: string;
  title: string;
  price: number;
  latitude: number;
  longitude: number;
  property_type: string;
  distance_m: number;
}

export interface RadiusQuery {
  lat: number;
  lng: number;
  radiusKm: number;
  pageSize?: number;
  cursor?: string;
}

/** GET /search/nearest-transit row (Backend spatial.service TransitRow). */
export interface TransitRow {
  id: string;
  title: string;
  price: number;
  latitude: number;
  longitude: number;
  property_type: string;
  station_id: string;
  station_name: string;
  station_line: string;
  station_type: string;
  transit_distance_m: number;
}

export type TransitType = "BTS" | "MRT" | "both";

/** A transit station near a specific listing (GET /search/listing/:id/transit). */
export interface StationNear {
  station_id: string;
  station_name: string;
  station_line: string;
  station_type: string;
  distance_m: number;
}

export interface StationsNearResponse {
  items: StationNear[];
}

export interface NearestTransitQuery {
  stationType?: TransitType;
  maxDistanceM?: number;
  pageSize?: number;
  cursor?: string;
}

/** GET /listings/:id/images/:imageId/url response. */
export interface ImageUrlResponse {
  url: string;
  expiresInSeconds: number;
}

/** GET /system/info response (Backend system.controller). */
export interface SystemInfo {
  apiVersion: string;
  retention: {
    searchLogDays: number;
    chatMessageDays: number;
    operationalLogDays: number;
    ipAddressDays: number;
    accountDeletionDays: number;
  };
  sla: {
    hasSla: boolean;
    note: string;
  };
  outOfScope: string[];
  valueScore: {
    formulaVersion: string;
    weights: Record<string, number>;
    normalization: unknown;
  };
}


// ── Auth (Backend auth module) ──────────────────────────────────────────────

/** Password length bounds (Backend password.service). */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** Token pair returned by login / refresh / Google sign-in. */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

export type UserRole = "USER" | "AGENT" | "ADMIN";

/** POST /auth/register response. */
export interface RegisterResponse {
  id: string;
  email: string;
  role: UserRole;
}

export interface RegisterRequest {
  email: string;
  password: string;
  /** Self-selected role at registration. Only USER or AGENT; defaults to USER. */
  role?: "USER" | "AGENT";
}

export interface LoginRequest {
  email: string;
  password: string;
}

/** POST /auth/google — either authenticated (with tokens) or a link challenge. */
export type GoogleSignInStatus = "authenticated" | "link_challenge_required";

export interface GoogleAuthenticatedResponse extends TokenPair {
  status: "authenticated";
}

export interface GoogleLinkChallengeResponse {
  status: "link_challenge_required";
  challenge: string;
  email: string;
}

export type GoogleSignInResponse =
  | GoogleAuthenticatedResponse
  | GoogleLinkChallengeResponse;

export interface GoogleSignInRequest {
  idToken: string;
}

export interface GoogleLinkConfirmRequest {
  challenge: string;
  password: string;
}

/** The current authenticated user, derived from the access token / register response. */
export interface AuthUser {
  id?: string;
  email?: string;
  role?: UserRole;
}


// ── Users (Backend users module) ────────────────────────────────────────────

export type AccountStatus = "ACTIVE" | "SUSPENDED" | "DELETED" | string;

/** GET /users/me — the authenticated account profile. */
export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  hasPassword: boolean;
  linkedProviders: string[];
  createdAt: string;
}

export interface UpdateProfileRequest {
  email: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// ── Favorites (Backend favorites module) ────────────────────────────────────

/** A favorite entry — an available listing or an unavailable marker. */
export type FavoriteView =
  | {
      favoriteId: string;
      available: true;
      listing: Listing;
      createdAt: string;
    }
  | {
      favoriteId: string;
      available: false;
      listingId: string;
      createdAt: string;
    };

export interface AddFavoriteResponse {
  favoriteId: string;
  created: boolean;
}

/** GET /favorites/:listingId/status response. */
export interface FavoriteStatus {
  favorited: boolean;
}

// ── Comparison (Backend comparison module) ──────────────────────────────────

export interface SubScore {
  value: number;
  weight: number;
  reason?: string;
}

/** Deterministic Value Score for one listing (recomputed on read). */
export interface ValueScoreResult {
  score: number;
  formulaVersion: string;
  weights: Record<string, number>;
  subScores: {
    priceValue: SubScore;
    transit: SubScore;
    amenities: SubScore;
    completeness: SubScore;
  };
  normalization: Record<string, unknown>;
  inputs: {
    price: number | null;
    areaSqm: number | null;
    amenityCount: number | null;
    transitDistanceM: number | null;
    completenessPresent: number | null;
  };
}

/** Item in GET /comparisons. */
export interface ComparisonListItem {
  id: string;
  name: string;
  memberCount: number;
  createdAt: string;
}

export interface ComparisonListResponse {
  items: ComparisonListItem[];
}

/** POST /comparisons response. */
export interface ComparisonCreated {
  id: string;
  name: string;
  createdAt: string;
}

/** A member row in GET /comparisons/:id. */
export type ComparisonMember =
  | {
      listingId: string;
      available: true;
      title: string;
      price: number;
      pricePerSqm: number;
      bedrooms: number;
      bathrooms: number;
      areaSqm: number;
      amenityCodes: string[];
      transitDistanceM: number | null;
      valueScore: ValueScoreResult;
    }
  | {
      listingId: string;
      available: false;
    };

/** GET /comparisons/:id — the list with members + Value Scores. */
export interface ComparisonDetail {
  id: string;
  name: string;
  createdAt: string;
  members: ComparisonMember[];
}

export interface AddMemberResponse {
  added: boolean;
}

// ── Chat (Backend chat module) ──────────────────────────────────────────────

/** POST /conversations response. */
export interface Conversation {
  id: string;
  userId: string;
  agentId: string;
  listingId: string;
}

/** A chat message (REST + WebSocket share this shape). */
export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface StartConversationRequest {
  listingId: string;
}

export interface SendMessageRequest {
  body: string;
}

/** GET /conversations/:id/sync response. */
export interface SyncResponse {
  messages: ChatMessage[];
}

/** Max message body length (Backend chat.service). */
export const MESSAGE_MAX_LENGTH = 2000;

// ── Deals & agent reviews (Backend deals module) ────────────────────────────

export type DealStatus = "PENDING_CONFIRMATION" | "COMPLETED" | "CANCELLED" | string;

/** A deal tied to a conversation (Backend DealView). */
export interface Deal {
  id: string;
  conversationId: string;
  userId: string;
  agentId: string;
  listingId: string | null;
  status: DealStatus;
  completedAt: string | null;
  createdAt: string;
  reviewed: boolean;
}

/** Aggregate agent rating (Backend AgentRatingSummary). */
export interface AgentRating {
  agentId: string;
  average: number | null;
  count: number;
}

/** A single agent review (Backend AgentReviewView). */
export interface AgentReview {
  id: string;
  rating: number;
  comment: string | null;
  reviewerId: string;
  createdAt: string;
}

export interface AgentReviewsResponse {
  items: AgentReview[];
}

export interface CreateReviewRequest {
  rating: number;
  comment?: string;
}

// ── WebSocket event payloads (Backend chat.gateway) ─────────────────────────

export interface WsReadEvent {
  conversationId: string;
  participantId: string;
  at: string;
}

export interface WsAuthErrorEvent {
  reason: string;
}

export interface WsReauthRequiredEvent {
  reason: string;
}

export interface WsAck {
  ok: boolean;
  message?: ChatMessage;
  error?: { code: string; message: string; retryAfter?: string };
}

export interface WsSyncAck {
  ok: boolean;
  messages: ChatMessage[];
}


// ── Agent: listings management (Backend listings + images modules) ──────────

export type ListingStatus =
  | "DRAFT"
  | "PENDING_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "ARCHIVED"
  | string;

/** Full listing view for the owning agent (serializeListingFull). */
export interface ListingFull {
  id: string;
  agentId: string;
  projectName: string;
  title: string;
  description: string;
  propertyType: string;
  price: number;
  areaSqm: number;
  bedrooms: number;
  bathrooms: number;
  floor: number | null;
  address: string | null;
  district: string | null;
  subdistrict: string | null;
  latitude: number | null;
  longitude: number | null;
  status: ListingStatus;
  rejectionReason: string | null;
  approvedAt: string | null;
  amenityCodes: string[];
  images: ListingImageRef[];
  createdAt: string;
  updatedAt: string;
}

export interface MyListingsResponse {
  items: ListingFull[];
}

/** Create-listing payload (Backend CreateListingDto). */
export interface CreateListingRequest {
  projectName: string;
  title: string;
  description: string;
  propertyType: string;
  price: number;
  areaSqm: number;
  bedrooms: number;
  bathrooms: number;
  floor?: number;
  address: string;
  district: string;
  subdistrict: string;
  latitude: number;
  longitude: number;
  amenityCodes?: string[];
}

/** Update-listing payload — all fields optional. */
export type UpdateListingRequest = Partial<CreateListingRequest>;

/** Listing field bounds (Backend listing.dto). */
export const LISTING_PRICE_MIN = 0;
export const LISTING_PRICE_MAX = 1_000_000_000;
export const LISTING_AREA_MAX = 10_000;
export const LISTING_ROOM_MIN = 0;
export const LISTING_ROOM_MAX = 100;

// ── Agent: image upload (presigned R2) ──────────────────────────────────────

/** Allowed image content types (Backend images.dto). */
export const IMAGE_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ImageContentType = (typeof IMAGE_CONTENT_TYPES)[number];
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_LISTING = 10;

/** POST /listings/:id/images/presign response. */
export interface PresignResult {
  imageId: string;
  objectKey: string;
  uploadUrl: string;
  expiresInSeconds: number;
}

/** POST /listings/:id/images/confirm response. */
export interface ConfirmResult {
  id: string;
  objectKey: string;
  status: string;
}


// ── Admin (Backend admin module) ────────────────────────────────────────────

/** GET /admin/stats — aggregate dashboard statistics. */
export interface AdminStats {
  accountsByRole: Record<string, number>;
  listingsByStatus: Record<string, number>;
  favorites: number;
  comparisons: number;
  conversations: number;
  searches: number;
}

export type TrendGroup = "daily" | "weekly" | "monthly";

/** GET /admin/trends — time-bucketed search counts. */
export interface TrendsResponse {
  group: TrendGroup;
  buckets: { bucket: string; count: number }[];
}

/** GET /admin/export/search-stats — aggregated search stats (no PII). */
export interface SearchStatsExport {
  byType: {
    searchType: string;
    count: number;
    avgDurationMs: number | null;
    avgTotalResults: number | null;
  }[];
}

/** Row in GET /admin/accounts. */
export interface AdminAccount {
  id: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  createdAt: string;
}

/** Row in GET /admin/listings. */
export interface AdminListingRow {
  id: string;
  title: string;
  status: ListingStatus;
  ownerId: string;
  price: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAccountsQuery {
  role?: UserRole;
  status?: AccountStatus;
  email?: string;
  createdFrom?: string;
  createdTo?: string;
  cursor?: string;
  pageSize?: number;
}

export interface AdminListingsQuery {
  status?: ListingStatus;
  ownerId?: string;
  createdFrom?: string;
  createdTo?: string;
  updatedFrom?: string;
  updatedTo?: string;
  cursor?: string;
  pageSize?: number;
}

export interface StatsQuery {
  from?: string;
  to?: string;
}

export interface TrendsQuery {
  from: string;
  to: string;
  group?: TrendGroup;
}
