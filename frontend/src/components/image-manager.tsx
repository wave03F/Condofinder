"use client";

import { useRef, useState } from "react";
import { agentApi, uploadToR2 } from "@/lib/api";
import {
  IMAGE_CONTENT_TYPES,
  IMAGE_MAX_BYTES,
  MAX_IMAGES_PER_LISTING,
  type ImageContentType,
  type ListingImageRef,
} from "@/lib/types";
import { Eyebrow, GhostButton, Spinner } from "@/components/ui/atoms";
import { ListingImage } from "@/components/listing-image";
import { useLocale } from "@/lib/locale-context";

interface ImageManagerProps {
  listingId: string;
  images: ListingImageRef[];
  /** Called after a successful upload or delete so the parent can refetch. */
  onChanged: () => void;
}

/**
 * Listing image manager implementing the 3-step presigned upload flow:
 *   1. POST /listings/:id/images/presign  -> { imageId, uploadUrl }
 *   2. PUT bytes directly to R2 (uploadUrl)
 *   3. POST /listings/:id/images/confirm  { imageId }
 * Plus delete. Shows object-key chips (binding is what matters here) rather
 * than fetching a signed read URL for every image.
 */
export function ImageManager({ listingId, images, onChanged }: ImageManagerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLocale();

  const atLimit = images.length >= MAX_IMAGES_PER_LISTING;

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;

    setError(null);

    if (!IMAGE_CONTENT_TYPES.includes(file.type as ImageContentType)) {
      setError(t("img.typeError"));
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      setError(t("img.sizeError"));
      return;
    }

    setBusy(true);
    try {
      // 1. presign
      const presign = await agentApi.presignImage(listingId, file.type as ImageContentType);
      // 2. PUT bytes to R2
      await uploadToR2(presign.uploadUrl, file, file.type);
      // 3. confirm (binds the object to the listing)
      await agentApi.confirmImage(listingId, presign.imageId);
      onChanged();
    } catch {
      setError(t("img.uploadError"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (imageId: string) => {
    setBusy(true);
    setError(null);
    try {
      await agentApi.deleteImage(listingId, imageId);
      onChanged();
    } catch {
      setError(t("img.deleteError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="border-t border-border pt-8">
      <div className="flex items-center justify-between">
        <Eyebrow>{t("img.images")}</Eyebrow>
        <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {images.length} / {MAX_IMAGES_PER_LISTING}
        </span>
      </div>

      {images.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {t("img.emptyHint").replace("{max}", String(MAX_IMAGES_PER_LISTING))}
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {images.map((img) => (
            <li
              key={img.id}
              className="flex items-center justify-between gap-3 border border-border px-3 py-2 text-xs"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="h-10 w-10 shrink-0 overflow-hidden border border-border">
                  <ListingImage
                    listingId={listingId}
                    imageId={img.id}
                    alt=""
                    className="h-full w-full"
                  />
                </span>
                <span className="truncate font-mono text-muted-foreground" title={img.objectKey}>
                  {img.objectKey.split("/").pop()}
                  {img.isPrimary ? (
                    <span className="ml-2 uppercase tracking-wide text-muted-foreground">
                      {t("img.primary")}
                    </span>
                  ) : null}
                </span>
              </span>
              <button
                type="button"
                onClick={() => remove(img.id)}
                disabled={busy}
                className="ml-3 shrink-0 uppercase tracking-wide text-muted-foreground underline underline-offset-4 hover:text-foreground disabled:opacity-40"
              >
                {t("img.delete")}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={onPick}
          className="hidden"
        />
        <GhostButton onClick={() => inputRef.current?.click()} disabled={busy || atLimit}>
          {busy ? t("img.uploading") : atLimit ? t("img.limitReached") : t("img.upload")}
        </GhostButton>
        {busy ? <Spinner /> : null}
      </div>

      {error ? (
        <p role="alert" aria-live="assertive" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      ) : null}
    </section>
  );
}
