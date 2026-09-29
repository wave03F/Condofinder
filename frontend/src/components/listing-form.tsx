"use client";

import { useState } from "react";
import type { CreateListingRequest, ListingFull } from "@/lib/types";
import { useLocale } from "@/lib/locale-context";
import { Button, FieldLabel, TextInput } from "@/components/ui/atoms";

export interface ListingFormValues {
  projectName: string;
  title: string;
  description: string;
  propertyType: string;
  price: string;
  areaSqm: string;
  bedrooms: string;
  bathrooms: string;
  floor: string;
  address: string;
  district: string;
  subdistrict: string;
  latitude: string;
  longitude: string;
  amenityCodes: string;
}

function toFormValues(listing?: ListingFull): ListingFormValues {
  return {
    projectName: listing?.projectName ?? "",
    title: listing?.title ?? "",
    description: listing?.description ?? "",
    propertyType: listing?.propertyType ?? "condo",
    price: listing?.price != null ? String(listing.price) : "",
    areaSqm: listing?.areaSqm != null ? String(listing.areaSqm) : "",
    bedrooms: listing?.bedrooms != null ? String(listing.bedrooms) : "",
    bathrooms: listing?.bathrooms != null ? String(listing.bathrooms) : "",
    floor: listing?.floor != null ? String(listing.floor) : "",
    address: listing?.address ?? "",
    district: listing?.district ?? "",
    subdistrict: listing?.subdistrict ?? "",
    latitude: listing?.latitude != null ? String(listing.latitude) : "",
    longitude: listing?.longitude != null ? String(listing.longitude) : "",
    amenityCodes: listing?.amenityCodes?.join(", ") ?? "",
  };
}

/** Convert form strings into the typed create/update payload. */
export function formValuesToRequest(v: ListingFormValues): CreateListingRequest {
  const amenityCodes = v.amenityCodes
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    projectName: v.projectName.trim(),
    title: v.title.trim(),
    description: v.description,
    propertyType: v.propertyType.trim(),
    price: Number(v.price),
    areaSqm: Number(v.areaSqm),
    bedrooms: Number(v.bedrooms),
    bathrooms: Number(v.bathrooms),
    floor: v.floor === "" ? undefined : Number(v.floor),
    address: v.address.trim(),
    district: v.district.trim(),
    subdistrict: v.subdistrict.trim(),
    latitude: Number(v.latitude),
    longitude: Number(v.longitude),
    amenityCodes: amenityCodes.length ? amenityCodes : undefined,
  };
}

interface ListingFormProps {
  initial?: ListingFull;
  submitLabel: string;
  submitting: boolean;
  fieldErrors?: Record<string, string>;
  onSubmit: (values: ListingFormValues) => void;
}

/** Shared create/edit listing form. Values are strings; parse on submit. */
export function ListingForm({
  initial,
  submitLabel,
  submitting,
  fieldErrors,
  onSubmit,
}: ListingFormProps) {
  const { t } = useLocale();
  const [values, setValues] = useState<ListingFormValues>(() => toFormValues(initial));

  const set = (key: keyof ListingFormValues, value: string) =>
    setValues((v) => ({ ...v, [key]: value }));

  const errFor = (key: string) =>
    fieldErrors?.[key] ? <p className="mt-1 text-xs text-red-600">{fieldErrors[key]}</p> : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(values);
      }}
      className="space-y-6"
    >
      <div>
        <FieldLabel>{t("form.title")}</FieldLabel>
        <TextInput
          value={values.title}
          onChange={(e) => set("title", e.target.value)}
          required
          maxLength={200}
        />
        {errFor("title")}
      </div>

      <div>
        <FieldLabel>{t("form.projectName")}</FieldLabel>
        <TextInput
          value={values.projectName}
          onChange={(e) => set("projectName", e.target.value)}
          required
          maxLength={200}
        />
        {errFor("projectName")}
      </div>

      <div>
        <FieldLabel>{t("form.description")}</FieldLabel>
        <textarea
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          maxLength={5000}
          rows={4}
          className="w-full resize-y border-b border-border bg-transparent py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
        />
        {errFor("description")}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <FieldLabel>{t("form.propertyType")}</FieldLabel>
          <TextInput
            value={values.propertyType}
            onChange={(e) => set("propertyType", e.target.value)}
            required
            maxLength={50}
          />
          {errFor("propertyType")}
        </div>
        <div>
          <FieldLabel>{t("form.price")}</FieldLabel>
          <TextInput
            type="number"
            value={values.price}
            onChange={(e) => set("price", e.target.value)}
            required
          />
          {errFor("price")}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <FieldLabel>{t("form.area")}</FieldLabel>
          <TextInput
            type="number"
            step="0.01"
            value={values.areaSqm}
            onChange={(e) => set("areaSqm", e.target.value)}
            required
          />
          {errFor("areaSqm")}
        </div>
        <div>
          <FieldLabel>{t("form.bedrooms")}</FieldLabel>
          <TextInput
            type="number"
            value={values.bedrooms}
            onChange={(e) => set("bedrooms", e.target.value)}
            required
          />
          {errFor("bedrooms")}
        </div>
        <div>
          <FieldLabel>{t("form.bathrooms")}</FieldLabel>
          <TextInput
            type="number"
            value={values.bathrooms}
            onChange={(e) => set("bathrooms", e.target.value)}
            required
          />
          {errFor("bathrooms")}
        </div>
        <div>
          <FieldLabel>{t("form.floor")}</FieldLabel>
          <TextInput
            type="number"
            value={values.floor}
            onChange={(e) => set("floor", e.target.value)}
          />
          {errFor("floor")}
        </div>
      </div>

      <div>
        <FieldLabel>{t("form.address")}</FieldLabel>
        <TextInput
          value={values.address}
          onChange={(e) => set("address", e.target.value)}
          required
          maxLength={300}
        />
        {errFor("address")}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <FieldLabel>{t("form.district")}</FieldLabel>
          <TextInput
            value={values.district}
            onChange={(e) => set("district", e.target.value)}
            required
            maxLength={100}
          />
          {errFor("district")}
        </div>
        <div>
          <FieldLabel>{t("form.subdistrict")}</FieldLabel>
          <TextInput
            value={values.subdistrict}
            onChange={(e) => set("subdistrict", e.target.value)}
            required
            maxLength={100}
          />
          {errFor("subdistrict")}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <FieldLabel>{t("form.latitude")}</FieldLabel>
          <TextInput
            type="number"
            step="any"
            value={values.latitude}
            onChange={(e) => set("latitude", e.target.value)}
            required
          />
          {errFor("latitude")}
        </div>
        <div>
          <FieldLabel>{t("form.longitude")}</FieldLabel>
          <TextInput
            type="number"
            step="any"
            value={values.longitude}
            onChange={(e) => set("longitude", e.target.value)}
            required
          />
          {errFor("longitude")}
        </div>
      </div>

      <div>
        <FieldLabel>{t("form.amenityCodes")}</FieldLabel>
        <TextInput
          value={values.amenityCodes}
          onChange={(e) => set("amenityCodes", e.target.value)}
          placeholder={t("form.amenityPlaceholder")}
        />
        {errFor("amenityCodes")}
      </div>

      <Button type="submit" disabled={submitting}>
        {submitting ? t("form.saving") : submitLabel}
      </Button>
    </form>
  );
}
