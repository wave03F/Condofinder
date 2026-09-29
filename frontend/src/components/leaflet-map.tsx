"use client";

import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Marker, Popup, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapCluster, MapPin, MapResponse } from "@/lib/types";
import { formatBahtCompact, formatNumber } from "@/lib/format";

export interface LeafletBounds {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

interface LeafletMapProps {
  center: [number, number];
  zoom: number;
  data?: MapResponse;
  /** Called (debounced by Leaflet's moveend) with the visible bounds. */
  onBoundsChange: (b: LeafletBounds) => void;
  priceLabel?: (price: number) => string;
}

/** A pin marker with a small price badge (divIcon, dependency-free styling). */
function priceIcon(price: number): L.DivIcon {
  const label = formatBahtCompact(price);
  return L.divIcon({
    className: "",
    html: `<div style="
      transform: translate(-50%, -100%);
      background:#0f172a;color:#fff;border-radius:9999px;
      padding:2px 8px;font-size:11px;font-weight:600;white-space:nowrap;
      box-shadow:0 1px 4px rgba(0,0,0,0.3);border:1px solid rgba(255,255,255,0.2);
    ">${label}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** Reports the map's bounds to the parent on every moveend/zoomend. */
function BoundsReporter({ onBoundsChange }: { onBoundsChange: (b: LeafletBounds) => void }) {
  const map = useMapEvents({
    moveend: () => emit(),
    zoomend: () => emit(),
  });
  function emit() {
    const b = map.getBounds();
    onBoundsChange({
      minLat: b.getSouth(),
      minLng: b.getWest(),
      maxLat: b.getNorth(),
      maxLng: b.getEast(),
    });
  }
  // Emit once on mount so the parent query matches the actual visible area.
  useEffect(() => {
    emit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

/** Keeps the view in sync if center/zoom props change externally (e.g. reset). */
function ViewController({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center[0], center[1], zoom]);
  return null;
}

export default function LeafletMap({
  center,
  zoom,
  data,
  onBoundsChange,
}: LeafletMapProps) {
  const items = data?.items ?? [];

  return (
    <MapContainer
      center={center}
      zoom={zoom}
      scrollWheelZoom
      style={{ height: "520px", width: "100%" }}
      className="z-0"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ViewController center={center} zoom={zoom} />
      <BoundsReporter onBoundsChange={onBoundsChange} />

      {items.map((item, i) => {
        if (item.type === "cluster") {
          const c = item as MapCluster;
          const radius = Math.min(34, 10 + Math.log2(c.count + 1) * 4);
          return (
            <CircleMarker
              key={`c-${i}`}
              center={[c.centroidLat, c.centroidLng]}
              radius={radius}
              pathOptions={{
                color: "#6366f1",
                fillColor: "#6366f1",
                fillOpacity: 0.35,
                weight: 2,
              }}
            >
              <Popup>{formatNumber(c.count)} listings in this area</Popup>
            </CircleMarker>
          );
        }
        const p = item as MapPin;
        return (
          <Marker key={p.id} position={[p.latitude, p.longitude]} icon={priceIcon(p.price)}>
            <Popup>
              <div style={{ minWidth: 160 }}>
                <strong>{p.title}</strong>
                <br />
                {formatBahtCompact(p.price)} · {p.propertyType}
                <br />
                <a href={`/listings/${p.id}`}>View listing →</a>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
