'use client';

import 'leaflet/dist/leaflet.css';
import type { CircleMarker, LayerGroup, Map as LeafletMap } from 'leaflet';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { IconButton } from '../button/IconButton';

/*
 * A thin wrapper around Leaflet for single recorded points: clock-in and clock-out positions and job sites.
 * It draws dots and labels only, never lines between points (there is no tracking to show). Tiles come from
 * NEXT_PUBLIC_MAP_TILE_URL with NEXT_PUBLIC_MAP_ATTRIBUTION; the page's CSP allows that origin for images.
 * Coordinates stay in the browser: nothing here logs or sends them anywhere but the tile server's tile grid.
 *
 * Full screen: the same map (zoom, position, selection) moves into a layer that fills the window, and the browser
 * hides its own bars where it allows a page to (not on iPhone Safari, where the layer alone fills the window).
 * Escape or the button leaves it again.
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

/** The full-screen button sits where Leaflet puts its controls, in the corner the zoom buttons leave free. */
const TOGGLE_CLASSES = 'absolute top-12 right-12 z-10 bg-surface-raised shadow-overlay';

export interface PointMapProps {
  points: readonly MapPoint[];
  sites?: readonly MapSite[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  /** Accessible name of the map region. */
  label: string;
  className?: string;
  /** Overlays drawn on the map, such as a legend; they stay on the map in full screen. */
  children?: ReactNode;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function PointMap({
  points,
  sites = [],
  selectedId,
  onSelect,
  label,
  className,
  children,
}: PointMapProps) {
  const t = useTranslations('common.map');
  const inlineHost = useRef<HTMLDivElement>(null);
  const fullScreenLayer = useRef<HTMLDivElement>(null);
  const enterButton = useRef<HTMLButtonElement>(null);
  const mapElement = useRef<HTMLDivElement | null>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const leaflet = useRef<typeof import('leaflet') | null>(null);
  const select = useRef(onSelect);
  const fittedKey = useRef<string | undefined>(undefined);
  /** Whether this map asked the browser for full screen, so it only ever leaves a full screen it entered. */
  const ownsFullScreen = useRef(false);
  const [ready, setReady] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);

  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);

  // Create the map once; Leaflet needs `window`, so it is imported in the browser only. It draws into an element
  // React does not render, so full screen can move the live map instead of building a second one.
  useEffect(() => {
    let cancelled = false;
    let created: LeafletMap | null = null;
    const element = document.createElement('div');
    element.className = 'isolate size-full';
    inlineHost.current?.appendChild(element);
    mapElement.current = element;

    void import('leaflet').then((L) => {
      if (cancelled) return;
      const reduceMotion = prefersReducedMotion();
      created = L.map(element, {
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

    // Leaflet only follows window resizes: tell it when its own box changes (full screen, a narrower layout).
    // invalidateSize keeps the centre of the view where it was.
    const resize =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => map.current?.invalidateSize({ animate: !prefersReducedMotion() }));
    resize?.observe(element);

    return () => {
      cancelled = true;
      resize?.disconnect();
      created?.remove();
      element.remove();
      mapElement.current = null;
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

  const enterFullScreen = useCallback(() => {
    setFullScreen(true);
    // Called from the click itself: browsers only grant full screen in answer to the user's own action.
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      ownsFullScreen.current = true;
      document.documentElement.requestFullscreen().catch(() => {
        // Refused (a browser policy, an embedding frame): the layer still fills the window, only the browser's
        // bars stay visible. Nothing to leave later.
        ownsFullScreen.current = false;
      });
    }
  }, []);

  const exitFullScreen = useCallback(() => {
    // Move the map back before the layer closes, so it never sits detached with no size.
    const element = mapElement.current;
    if (element && inlineHost.current && element.parentElement !== inlineHost.current) {
      inlineHost.current.appendChild(element);
    }
    setFullScreen(false);
    if (ownsFullScreen.current) {
      ownsFullScreen.current = false;
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {
          // The browser had already left full screen on its own; there is nothing left to undo.
        });
      }
    }
  }, []);

  // Escape in browser full screen is taken by the browser itself: follow it when it leaves, and leave full screen
  // if the map goes away while it is open (e.g. the drawer around it closes).
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && ownsFullScreen.current) {
        ownsFullScreen.current = false;
        exitFullScreen();
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (ownsFullScreen.current && document.fullscreenElement) {
        ownsFullScreen.current = false;
        document.exitFullscreen().catch(() => {
          // Already left: nothing to undo.
        });
      }
    };
  }, [exitFullScreen]);

  // The full-screen layer mounts its host in the same commit as it opens: move the live map into it.
  const attachToLayer = useCallback((host: HTMLDivElement | null) => {
    if (host && mapElement.current) host.appendChild(mapElement.current);
  }, []);

  return (
    <>
      <div
        role="region"
        aria-label={label}
        className={cn('relative isolate z-0 overflow-hidden bg-surface-sunken', className)}
      >
        <div ref={inlineHost} className="absolute inset-0" />
        <IconButton
          ref={enterButton}
          label={t('enterFullScreen')}
          icon={<Maximize2 aria-hidden />}
          variant="outline"
          onClick={enterFullScreen}
          className={TOGGLE_CLASSES}
        />
        {fullScreen ? null : children}
      </div>

      <DialogPrimitive.Root
        open={fullScreen}
        onOpenChange={(open) => (open ? enterFullScreen() : exitFullScreen())}
      >
        <DialogPrimitive.Portal>
          {/* Radix locks the page's scrolling through the overlay: without it the page behind still scrolls. */}
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-surface-sunken" />
          <DialogPrimitive.Content
            ref={fullScreenLayer}
            aria-describedby={undefined}
            // Focus the layer itself, not its first control: the zoom buttons come before the exit button.
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              fullScreenLayer.current?.focus();
            }}
            // There is no Radix trigger to return to: give focus back to the button that opened the layer.
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              enterButton.current?.focus();
            }}
            className="fixed inset-0 z-50 overflow-hidden bg-surface-sunken outline-none motion-safe:animate-fade-in"
          >
            <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>
            <div ref={attachToLayer} className="absolute inset-0" />
            <IconButton
              label={t('exitFullScreen')}
              icon={<Minimize2 aria-hidden />}
              variant="outline"
              onClick={exitFullScreen}
              className={TOGGLE_CLASSES}
            />
            {children}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
