'use client';

import 'leaflet/dist/leaflet.css';
import type { CircleMarker, LayerGroup, Map as LeafletMap } from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

/*
 * A thin wrapper around Leaflet for single recorded points: clock-in and clock-out positions and job sites.
 * It draws dots and labels only, never lines between points (there is no tracking to show). Tiles come from
 * NEXT_PUBLIC_MAP_TILE_URL with NEXT_PUBLIC_MAP_ATTRIBUTION; the page's CSP allows that origin for images.
 * Coordinates stay in the browser: nothing here logs or sends them anywhere but the tile server's tile grid.
 */

const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL;
const ATTRIBUTION = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION;

/** Whether a tile server is configured; without one the points are drawn on a blank background. */
export const MAP_TILES_CONFIGURED = Boolean(TILE_URL);

export type MapPointKind = 'start' | 'stop' | 'review';

export interface MapPoint {
  id: string;
  latitude: number;
  longitude: number;
  kind: MapPointKind;
  /** Shown as the point's tooltip, e.g. "Arben Krasniqi · Clock-in 07:12". */
  label: string;
}

export interface MapSite {
  id: string;
  latitude: number;
  longitude: number;
  name: string;
}

/** Dot colours from the theme: clock-in green, clock-out navy, needs review red. White ring for contrast. */
const KIND_CLASSES: Record<MapPointKind, string> = {
  start: 'fill-status-success stroke-surface-default',
  stop: 'fill-brand-navy stroke-surface-default',
  review: 'fill-status-danger stroke-surface-default',
};
const SELECTED_CLASS = 'stroke-brand-fiber-cyan';

const DEFAULT_CENTER: [number, number] = [51.34, 12.37];
const DEFAULT_ZOOM = 12;
const MAX_FIT_ZOOM = 17;
const POINT_RADIUS = 6;
const SELECTED_RADIUS = 9;

export interface PointMapProps {
  points: readonly MapPoint[];
  sites?: readonly MapSite[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  /** Accessible name of the map region. */
  label: string;
  className?: string;
}

export function PointMap({ points, sites = [], selectedId, onSelect, label, className }: PointMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const leaflet = useRef<typeof import('leaflet') | null>(null);
  const select = useRef(onSelect);
  const fittedKey = useRef<string | undefined>(undefined);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);

  // Create the map once; Leaflet needs `window`, so it is imported in the browser only.
  useEffect(() => {
    let cancelled = false;
    let created: LeafletMap | null = null;
    void import('leaflet').then((L) => {
      if (cancelled || !container.current) return;
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      created = L.map(container.current, {
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        zoomAnimation: !reduceMotion,
        fadeAnimation: !reduceMotion,
        markerZoomAnimation: !reduceMotion,
        attributionControl: true,
      });
      created.attributionControl.setPrefix(false);
      if (TILE_URL) {
        L.tileLayer(TILE_URL, { attribution: ATTRIBUTION ?? '', maxZoom: 19 }).addTo(created);
      }
      leaflet.current = L;
      map.current = created;
      layer.current = L.layerGroup().addTo(created);
      setReady(true);
    });
    return () => {
      cancelled = true;
      created?.remove();
      map.current = null;
      layer.current = null;
    };
  }, []);

  // Redraw the dots and sites whenever they or the selection change.
  useEffect(() => {
    const L = leaflet.current;
    const group = layer.current;
    const target = map.current;
    if (!ready || !L || !group || !target) return;
    group.clearLayers();
    for (const site of sites) {
      const chip = document.createElement('span');
      chip.className =
        'inline-flex whitespace-nowrap rounded-control bg-brand-navy px-6 py-2 fga-label text-text-on-brand shadow-overlay';
      chip.textContent = site.name;
      L.marker([site.latitude, site.longitude], {
        icon: L.divIcon({ html: chip, className: '', iconSize: undefined, iconAnchor: [0, 28] }),
        keyboard: false,
        interactive: false,
      }).addTo(group);
    }
    for (const point of points) {
      const selected = point.id === selectedId;
      const tooltip = document.createElement('span');
      tooltip.textContent = point.label;
      const dot: CircleMarker = L.circleMarker([point.latitude, point.longitude], {
        radius: selected ? SELECTED_RADIUS : POINT_RADIUS,
        weight: selected ? 3 : 2,
        fillOpacity: 1,
        className: cn(KIND_CLASSES[point.kind], selected && SELECTED_CLASS),
      });
      dot.bindTooltip(tooltip, { direction: 'top', offset: [0, -POINT_RADIUS] });
      dot.on('click', () => select.current?.(point.id));
      dot.addTo(group);
      if (selected) dot.bringToFront();
    }
    // Fit the view when the set of places changes, not when only the selection does.
    const key = [...points.map((p) => p.id), ...sites.map((s) => s.id)].join('|');
    if (key !== fittedKey.current) {
      fittedKey.current = key;
      const coordinates: [number, number][] = [
        ...points.map((p): [number, number] => [p.latitude, p.longitude]),
        ...sites.map((s): [number, number] => [s.latitude, s.longitude]),
      ];
      if (coordinates.length > 0) {
        target.fitBounds(L.latLngBounds(coordinates), { padding: [32, 32], maxZoom: MAX_FIT_ZOOM });
      }
    }
  }, [points, sites, selectedId, ready]);

  // Keep the selected point in view.
  useEffect(() => {
    const point = points.find((p) => p.id === selectedId);
    if (!ready || !point || !map.current) return;
    const bounds = map.current.getBounds();
    if (!bounds.contains([point.latitude, point.longitude]))
      map.current.panTo([point.latitude, point.longitude]);
  }, [points, selectedId, ready]);

  return (
    <div
      ref={container}
      role="region"
      aria-label={label}
      className={cn('isolate z-0 overflow-hidden bg-surface-sunken', className)}
    />
  );
}
