import { apiFetch } from "./api-client";
import type {
  AddFavoriteResponse,
  AddMemberResponse,
  AgentRating,
  AgentReview,
  AgentReviewsResponse,
  ChangePasswordRequest,
  ChatMessage,
  ComparisonCreated,
  ComparisonDetail,
  ComparisonListResponse,
  Conversation,
  CreateReviewRequest,
  Deal,
  FavoriteStatus,
  FavoriteView,
  GoogleLinkConfirmRequest,
  GoogleSignInRequest,
  GoogleSignInResponse,
  ImageUrlResponse,
  Listing,
  LoginRequest,
  MapBoundsQuery,
  MapResponse,
  NearestTransitQuery,
  PaginatedResult,
  RadiusQuery,
  RadiusRow,
  RegisterRequest,
  RegisterResponse,
  SearchListingsQuery,
  StationsNearResponse,
  SyncResponse,
  SystemInfo,
  TokenPair,
  TransitRow,
  UpdateProfileRequest,
  UserProfile,
} from "./types";

/** GET /api/search/listings — text + structured search with cursor pagination. */
export const searchApi = {
  listings(query: SearchListingsQuery, signal?: AbortSignal) {
    return apiFetch<PaginatedResult<Listing>>("/search/listings", { query, signal });
  },
};

/** GET /api/map — pins/clusters within a WGS84 bounding box. */
export const mapApi = {
  data(query: MapBoundsQuery, signal?: AbortSignal) {
    return apiFetch<MapResponse>("/map", { query, signal });
  },
};

/** GET /api/search/radius and /api/search/nearest-transit — distance-ordered. */
export const spatialApi = {
  radius(query: RadiusQuery, signal?: AbortSignal) {
    return apiFetch<PaginatedResult<RadiusRow>>("/search/radius", { query, signal });
  },
  nearestTransit(query: NearestTransitQuery, signal?: AbortSignal) {
    return apiFetch<PaginatedResult<TransitRow>>("/search/nearest-transit", { query, signal });
  },
};

/** GET /api/listings/:id and image read URLs. */
export const listingsApi = {
  byId(id: string, signal?: AbortSignal) {
    return apiFetch<Listing>(`/listings/${encodeURIComponent(id)}`, { signal });
  },
  /**
   * Short-lived presigned read URL for a bound image. Works anonymously for an
   * APPROVED listing; `auth: true` attaches the token when signed in so the
   * owning agent (or an admin) can also preview images on an unpublished
   * listing — which is what the agent authoring flow needs.
   */
  imageUrl(listingId: string, imageId: string, signal?: AbortSignal) {
    return apiFetch<ImageUrlResponse>(
      `/listings/${encodeURIComponent(listingId)}/images/${encodeURIComponent(imageId)}/url`,
      { signal, auth: true },
    );
  },
  /** GET /search/listing/:id/transit — nearest transit stations to a listing (public). */
  stationsNear(id: string, limit = 3, signal?: AbortSignal) {
    return apiFetch<StationsNearResponse>(
      `/search/listing/${encodeURIComponent(id)}/transit`,
      { query: { limit }, signal },
    );
  },
};

/** GET /api/system/info — version, retention, SLA, scope, value score. */
export const systemApi = {
  info(signal?: AbortSignal) {
    return apiFetch<SystemInfo>("/system/info", { signal });
  },
};

/** POST /api/auth/* — authentication (Backend auth module). */
export const authApi = {
  register(body: RegisterRequest, signal?: AbortSignal) {
    return apiFetch<RegisterResponse>("/auth/register", { method: "POST", body, signal });
  },
  login(body: LoginRequest, signal?: AbortSignal) {
    return apiFetch<TokenPair>("/auth/login", { method: "POST", body, signal });
  },
  refresh(refreshToken: string, signal?: AbortSignal) {
    return apiFetch<TokenPair>("/auth/refresh", {
      method: "POST",
      body: { refreshToken },
      signal,
    });
  },
  logout(refreshToken: string, signal?: AbortSignal) {
    return apiFetch<void>("/auth/logout", { method: "POST", body: { refreshToken }, signal });
  },
  google(body: GoogleSignInRequest, signal?: AbortSignal) {
    return apiFetch<GoogleSignInResponse>("/auth/google", { method: "POST", body, signal });
  },
  googleLinkConfirm(body: GoogleLinkConfirmRequest, signal?: AbortSignal) {
    return apiFetch<TokenPair>("/auth/google/link/confirm", { method: "POST", body, signal });
  },
};

/** /api/users/me — self-service profile & account settings (auth required). */
export const usersApi = {
  me(signal?: AbortSignal) {
    return apiFetch<UserProfile>("/users/me", { auth: true, signal });
  },
  updateEmail(body: UpdateProfileRequest, signal?: AbortSignal) {
    return apiFetch<UserProfile>("/users/me", { method: "PATCH", auth: true, body, signal });
  },
  /** PATCH /users/me/role — self-service USER/AGENT switch. */
  changeRole(role: "USER" | "AGENT", signal?: AbortSignal) {
    return apiFetch<UserProfile>("/users/me/role", {
      method: "PATCH",
      auth: true,
      body: { role },
      signal,
    });
  },
  changePassword(body: ChangePasswordRequest, signal?: AbortSignal) {
    return apiFetch<void>("/users/me/password", {
      method: "PATCH",
      auth: true,
      body,
      signal,
    });
  },
  unlinkGoogle(signal?: AbortSignal) {
    return apiFetch<void>("/users/me/google", { method: "DELETE", auth: true, signal });
  },
  /** DELETE /users/me — request account deletion (status DELETION_PENDING). */
  deleteMe(signal?: AbortSignal) {
    return apiFetch<void>("/users/me", { method: "DELETE", auth: true, signal });
  },
};

/** /api/favorites — user favorites (auth required). */
export const favoritesApi = {
  list(cursor?: string, pageSize?: number, signal?: AbortSignal) {
    return apiFetch<PaginatedResult<FavoriteView>>("/favorites", {
      auth: true,
      query: { cursor, pageSize },
      signal,
    });
  },
  add(listingId: string, signal?: AbortSignal) {
    return apiFetch<AddFavoriteResponse>("/favorites", {
      method: "POST",
      auth: true,
      body: { listingId },
      signal,
    });
  },
  /** GET /favorites/:listingId/status — whether the listing is favorited by the user. */
  status(listingId: string, signal?: AbortSignal) {
    return apiFetch<FavoriteStatus>(
      `/favorites/${encodeURIComponent(listingId)}/status`,
      { auth: true, signal },
    );
  },
  remove(listingId: string, signal?: AbortSignal) {
    return apiFetch<void>(`/favorites/${encodeURIComponent(listingId)}`, {
      method: "DELETE",
      auth: true,
      signal,
    });
  },
};

/** /api/comparisons — comparison lists + compare table with Value Score. */
export const comparisonsApi = {
  list(signal?: AbortSignal) {
    return apiFetch<ComparisonListResponse>("/comparisons", { auth: true, signal });
  },
  create(name: string, signal?: AbortSignal) {
    return apiFetch<ComparisonCreated>("/comparisons", {
      method: "POST",
      auth: true,
      body: { name },
      signal,
    });
  },
  byId(id: string, signal?: AbortSignal) {
    return apiFetch<ComparisonDetail>(`/comparisons/${encodeURIComponent(id)}`, {
      auth: true,
      signal,
    });
  },
  addMember(id: string, listingId: string, signal?: AbortSignal) {
    return apiFetch<AddMemberResponse>(`/comparisons/${encodeURIComponent(id)}/members`, {
      method: "POST",
      auth: true,
      body: { listingId },
      signal,
    });
  },
  removeMember(id: string, listingId: string, signal?: AbortSignal) {
    return apiFetch<void>(
      `/comparisons/${encodeURIComponent(id)}/members/${encodeURIComponent(listingId)}`,
      { method: "DELETE", auth: true, signal },
    );
  },
};

/** /api/conversations — chat REST (the realtime path is the WS gateway). */
export const chatApi = {
  start(listingId: string, signal?: AbortSignal) {
    return apiFetch<Conversation>("/conversations", {
      method: "POST",
      auth: true,
      body: { listingId },
      signal,
    });
  },
  history(id: string, cursor?: string, pageSize?: number, signal?: AbortSignal) {
    return apiFetch<PaginatedResult<ChatMessage>>(
      `/conversations/${encodeURIComponent(id)}/messages`,
      { auth: true, query: { cursor, pageSize }, signal },
    );
  },
  send(id: string, body: string, signal?: AbortSignal) {
    return apiFetch<ChatMessage>(`/conversations/${encodeURIComponent(id)}/messages`, {
      method: "POST",
      auth: true,
      body: { body },
      signal,
    });
  },
  markRead(id: string, signal?: AbortSignal) {
    return apiFetch<void>(`/conversations/${encodeURIComponent(id)}/read`, {
      method: "POST",
      auth: true,
      signal,
    });
  },
  sync(id: string, afterMessageId?: string, signal?: AbortSignal) {
    return apiFetch<SyncResponse>(`/conversations/${encodeURIComponent(id)}/sync`, {
      auth: true,
      query: { afterMessageId },
      signal,
    });
  },
};

/** /api deals & agent reviews (Backend deals module). */
export const dealsApi = {
  /** GET the deal tied to a conversation (participant), or null. */
  getForConversation(conversationId: string, signal?: AbortSignal) {
    return apiFetch<Deal | null>(
      `/conversations/${encodeURIComponent(conversationId)}/deal`,
      { auth: true, signal },
    );
  },
  /** Agent proposes closing the deal for a conversation. */
  propose(conversationId: string, signal?: AbortSignal) {
    return apiFetch<Deal>(`/conversations/${encodeURIComponent(conversationId)}/deal`, {
      method: "POST",
      auth: true,
      signal,
    });
  },
  /** User confirms the deal is completed. */
  confirm(dealId: string, signal?: AbortSignal) {
    return apiFetch<Deal>(`/deals/${encodeURIComponent(dealId)}/confirm`, {
      method: "POST",
      auth: true,
      signal,
    });
  },
  /** Either participant cancels a pending deal. */
  cancel(dealId: string, signal?: AbortSignal) {
    return apiFetch<Deal>(`/deals/${encodeURIComponent(dealId)}/cancel`, {
      method: "POST",
      auth: true,
      signal,
    });
  },
  /** User reviews the agent for a completed deal. */
  review(dealId: string, body: CreateReviewRequest, signal?: AbortSignal) {
    return apiFetch<AgentReview>(`/deals/${encodeURIComponent(dealId)}/review`, {
      method: "POST",
      auth: true,
      body,
      signal,
    });
  },
  /** Public: an agent's aggregate rating. */
  agentRating(agentId: string, signal?: AbortSignal) {
    return apiFetch<AgentRating>(`/agents/${encodeURIComponent(agentId)}/rating`, { signal });
  },
  /** Public: an agent's recent reviews. */
  agentReviews(agentId: string, signal?: AbortSignal) {
    return apiFetch<AgentReviewsResponse>(`/agents/${encodeURIComponent(agentId)}/reviews`, {
      signal,
    });
  },
};


// ── Agent: listings + image management ──────────────────────────────────────
import type {
  ConfirmResult,
  CreateListingRequest,
  ImageContentType,
  ListingFull,
  MyListingsResponse,
  PresignResult,
  UpdateListingRequest,
} from "./types";

/**
 * Upload file bytes directly to the presigned R2 URL. This is a direct PUT to
 * object storage (NOT the /api backend), so it bypasses apiFetch. The
 * Content-Type must match the one used when presigning.
 */
export async function uploadToR2(
  uploadUrl: string,
  file: File | Blob,
  contentType: string,
): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!res.ok) {
    throw new Error(`Upload failed (${res.status})`);
  }
}

/** /api/listings — agent-owned listing management + images (auth required). */
export const agentApi = {
  // Listings
  listMine(signal?: AbortSignal) {
    return apiFetch<MyListingsResponse>("/listings/mine", { auth: true, signal });
  },
  getMine(id: string, signal?: AbortSignal) {
    return apiFetch<ListingFull>(`/listings/mine/${encodeURIComponent(id)}`, {
      auth: true,
      signal,
    });
  },
  create(body: CreateListingRequest, signal?: AbortSignal) {
    return apiFetch<ListingFull>("/listings", { method: "POST", auth: true, body, signal });
  },
  update(id: string, body: UpdateListingRequest, signal?: AbortSignal) {
    return apiFetch<ListingFull>(`/listings/${encodeURIComponent(id)}`, {
      method: "PATCH",
      auth: true,
      body,
      signal,
    });
  },
  submit(id: string, signal?: AbortSignal) {
    return apiFetch<ListingFull>(`/listings/${encodeURIComponent(id)}/submit`, {
      method: "POST",
      auth: true,
      signal,
    });
  },
  archive(id: string, signal?: AbortSignal) {
    return apiFetch<ListingFull>(`/listings/${encodeURIComponent(id)}/archive`, {
      method: "POST",
      auth: true,
      signal,
    });
  },

  // Images (presigned R2 flow)
  presignImage(listingId: string, contentType: ImageContentType, signal?: AbortSignal) {
    return apiFetch<PresignResult>(
      `/listings/${encodeURIComponent(listingId)}/images/presign`,
      { method: "POST", auth: true, body: { contentType }, signal },
    );
  },
  confirmImage(listingId: string, imageId: string, signal?: AbortSignal) {
    return apiFetch<ConfirmResult>(
      `/listings/${encodeURIComponent(listingId)}/images/confirm`,
      { method: "POST", auth: true, body: { imageId }, signal },
    );
  },
  deleteImage(listingId: string, imageId: string, signal?: AbortSignal) {
    return apiFetch<void>(
      `/listings/${encodeURIComponent(listingId)}/images/${encodeURIComponent(imageId)}`,
      { method: "DELETE", auth: true, signal },
    );
  },
};


// ── Admin (Backend admin module) ────────────────────────────────────────────
import type {
  AdminAccount,
  AdminAccountsQuery,
  AdminListingRow,
  AdminListingsQuery,
  AdminStats,
  ListingFull as ListingFullType,
  SearchStatsExport,
  StatsQuery,
  TrendsQuery,
  TrendsResponse,
  UserRole as UserRoleType,
} from "./types";

/** /api/admin/* and listing moderation. All require role ADMIN. */
export const adminApi = {
  stats(query: StatsQuery = {}, signal?: AbortSignal) {
    return apiFetch<AdminStats>("/admin/stats", { auth: true, query, signal });
  },
  trends(query: TrendsQuery, signal?: AbortSignal) {
    return apiFetch<TrendsResponse>("/admin/trends", { auth: true, query, signal });
  },
  exportSearchStats(query: StatsQuery = {}, signal?: AbortSignal) {
    return apiFetch<SearchStatsExport>("/admin/export/search-stats", {
      auth: true,
      query,
      signal,
    });
  },

  listAccounts(query: AdminAccountsQuery = {}, signal?: AbortSignal) {
    return apiFetch<PaginatedResult<AdminAccount>>("/admin/accounts", {
      auth: true,
      query,
      signal,
    });
  },
  suspend(id: string, signal?: AbortSignal) {
    return apiFetch<void>(`/admin/accounts/${encodeURIComponent(id)}/suspend`, {
      method: "POST",
      auth: true,
      signal,
    });
  },
  restore(id: string, signal?: AbortSignal) {
    return apiFetch<void>(`/admin/accounts/${encodeURIComponent(id)}/restore`, {
      method: "POST",
      auth: true,
      signal,
    });
  },
  changeRole(id: string, role: UserRoleType, signal?: AbortSignal) {
    return apiFetch<void>(`/admin/accounts/${encodeURIComponent(id)}/role`, {
      method: "PATCH",
      auth: true,
      body: { role },
      signal,
    });
  },

  listListings(query: AdminListingsQuery = {}, signal?: AbortSignal) {
    return apiFetch<PaginatedResult<AdminListingRow>>("/admin/listings", {
      auth: true,
      query,
      signal,
    });
  },
  approve(listingId: string, signal?: AbortSignal) {
    return apiFetch<ListingFullType>(`/listings/${encodeURIComponent(listingId)}/approve`, {
      method: "POST",
      auth: true,
      signal,
    });
  },
  reject(listingId: string, reason: string, signal?: AbortSignal) {
    return apiFetch<ListingFullType>(`/listings/${encodeURIComponent(listingId)}/reject`, {
      method: "POST",
      auth: true,
      body: { reason },
      signal,
    });
  },
};
