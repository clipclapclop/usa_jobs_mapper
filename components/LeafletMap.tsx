"use client";

import { useEffect, useMemo, useRef } from "react";

import type { Position } from "@/lib/usajobs";

type MapProps = {
  positions: Position[];
  continentalUs: boolean;
  zoomOnRadius: boolean;
  radius: number;
  radiusCenter: [number, number];
  mapHeight: number;
  queryString: string;
};

type LeafletLocationLabel = {
  tooltip: string;
  popup: string;
  latLong: [number, number];
  found: boolean;
};

const DEFAULT_BOUNDS = {
  maxLat: 49.371643,
  minLat: 25.827089,
  maxLong: -66.927119,
  minLong: -124.63944,
};

type LeafletMapInstance = {
  remove: () => void;
  fitBounds: (bounds: [[number, number], [number, number]]) => LeafletMapInstance;
};

type LeafletNamespace = {
  map: (element: HTMLElement) => LeafletMapInstance;
  tileLayer: (url: string, options: Record<string, unknown>) => { addTo: (map: LeafletMapInstance) => void };
  marker: (
    latLong: [number, number],
    options?: Record<string, unknown>,
  ) => {
    addTo: (map: LeafletMapInstance) => {
      bindTooltip: (text: string, options?: Record<string, unknown>) => void;
      bindPopup: (text: string, options?: Record<string, unknown>) => void;
    };
  };
  circle: (
    center: [number, number],
    options: Record<string, unknown>,
  ) => { addTo: (map: LeafletMapInstance) => void };
  icon: (options: Record<string, unknown>) => unknown;
};

function isMobile(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|Windows Phone/i.test(navigator.userAgent);
}

function makeTooltip(job: Position): string {
  const highGrade = job.low_grade === job.high_grade ? "" : ` - ${job.high_grade}`;
  return `${job.title}<br>Grade: ${job.low_grade}${highGrade}<br>Number of locations: ${job.locations.length}<br><br>`;
}

function buildLocations(positions: Position[]): Map<string, [Position[], [[number, number], boolean]]> {
  const grouped = new Map<string, [Position[], [[number, number], boolean]]>();
  for (const position of positions) {
    for (const location of position.locations) {
      const latLong: [number, number] = [Number.parseFloat(location.latitude), Number.parseFloat(location.longitude)];
      const existing = grouped.get(location.name);
      if (existing) {
        existing[0].push(position);
      } else {
        grouped.set(location.name, [[position], [latLong, location.found]]);
      }
    }
  }
  return grouped;
}

function makeLocationLabels(
  grouped: Map<string, [Position[], [[number, number], boolean]]>,
  queryString: string,
  zoomOnRadius: boolean,
): LeafletLocationLabel[] {
  const mobile = isMobile();
  const labels: LeafletLocationLabel[] = [];

  for (const [locationName, info] of grouped.entries()) {
    let toolTipText = `<strong>${locationName}</strong>:<br>`;
    let popupText = mobile ? `<strong>${locationName}</strong>:<br>` : "";

    for (const position of info[0]) {
      toolTipText += makeTooltip(position);

      let seeAllLocations = "";
      if (position.locations.length > 1) {
        seeAllLocations += `<a class="location-link" href="/job/${encodeURIComponent(position.id)}?${queryString}&focusRadius=false" target="_blank" rel="noopener noreferrer">See All Locations</a>`;
        if (zoomOnRadius) {
          seeAllLocations += ` <a class="location-link" href="/job/${encodeURIComponent(position.id)}?${queryString}&focusRadius=true" target="_blank" rel="noopener noreferrer">See Locations in Radius</a>`;
        }
        seeAllLocations += "<br>";
      }

      const title = mobile ? makeTooltip(position).replace(/<br><br>$/, "") : position.title;
      popupText += `${title}<br><a href="${position.url}" target="_blank" rel="noopener noreferrer">${position.url}</a><br>${seeAllLocations}<br>`;
    }

    labels.push({
      tooltip: toolTipText,
      popup: popupText,
      latLong: info[1][0],
      found: info[1][1],
    });
  }

  return labels;
}

async function loadLeafletScript(): Promise<void> {
  if (typeof window === "undefined") return;
  if ((window as Window & { L?: unknown }).L) return;

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.7.1/dist/leaflet.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Unable to load Leaflet script."));
    document.body.appendChild(script);
  });
}

export function LeafletMap({
  positions,
  continentalUs,
  zoomOnRadius,
  radius,
  radiusCenter,
  mapHeight,
  queryString,
}: MapProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMapInstance | null>(null);

  const labels = useMemo(() => {
    const grouped = buildLocations(positions);
    return makeLocationLabels(grouped, queryString, zoomOnRadius);
  }, [positions, queryString, zoomOnRadius]);

  useEffect(() => {
    let cancelled = false;

    const renderMap = async () => {
      await loadLeafletScript();
      if (cancelled || !rootRef.current) return;

      const L = (window as unknown as { L?: LeafletNamespace }).L;
      if (!L) return;

      if (mapRef.current) {
        mapRef.current.remove();
      }

      let maxLat = DEFAULT_BOUNDS.maxLat;
      let minLat = DEFAULT_BOUNDS.minLat;
      let maxLong = DEFAULT_BOUNDS.maxLong;
      let minLong = DEFAULT_BOUNDS.minLong;

      let sw: [number, number] = [minLat, minLong];
      let ne: [number, number] = [maxLat, maxLong];

      if (positions.length > 0) {
        const latitudes: number[] = [];
        const longitudes: number[] = [];
        for (const position of positions) {
          for (const location of position.locations) {
            latitudes.push(Number.parseFloat(location.latitude));
            longitudes.push(Number.parseFloat(location.longitude));
          }
        }

        let n = Math.max(...latitudes);
        let e = Math.max(...longitudes);
        let s = Math.min(...latitudes);
        let w = Math.min(...longitudes);

        if (zoomOnRadius && radiusCenter[0] > 0.001 && radius > 0.001) {
          const radiusAtLat = Math.sin(radiusCenter[0]) * 24901.461 / (2 * Math.PI);
          const circumferenceAtLat = Math.PI * radiusAtLat ** 2;
          const degreesPerMileAtLat = 360 / circumferenceAtLat;
          const degrees = radius * degreesPerMileAtLat;
          maxLat = radiusCenter[0] + (360 / 24859.734) * radius;
          minLat = radiusCenter[0] - (360 / 24859.734) * radius;
          maxLong = radiusCenter[1] + degrees;
          minLong = radiusCenter[1] - degrees;
          n = Math.min(maxLat, n);
          e = Math.min(maxLong, e);
          s = Math.max(minLat, s);
          w = Math.max(minLong, w);
        } else if (continentalUs) {
          n = Math.min(maxLat, n);
          e = Math.min(maxLong, e);
          s = Math.max(minLat, s);
          w = Math.max(minLong, w);
        }

        ne = [n, e];
        sw = [s, w];
      }

      const map = L.map(rootRef.current).fitBounds([sw, ne]);
      mapRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png?{foo}", {
        foo: "bar",
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);

      const desktop = !isMobile();
      for (const location of labels) {
        if (!location.found) continue;
        const marker = L.marker(location.latLong).addTo(map);
        if (desktop) {
          marker.bindTooltip(location.tooltip.replace(/<br><br>$/, ""), { maxWidth: 350 });
        }
        marker.bindPopup(location.popup.replace(/<br><br>$/, ""), { maxWidth: 350 });
      }

      let lostTooltip = "";
      let lostPopup = "";
      let lostLocation: [number, number] | null = null;
      for (const location of labels) {
        if (location.found) continue;
        lostTooltip += location.tooltip;
        lostPopup += location.popup;
        lostLocation = location.latLong;
      }

      if (lostTooltip && lostLocation) {
        const leafletIcon = L.icon({
          iconUrl: "/images/missing_locations.ico",
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });
        const marker = L.marker(lostLocation, { icon: leafletIcon }).addTo(map);
        if (desktop) {
          marker.bindTooltip(
            `THESE JOBS ARE NOT CORRECTLY LOCATED<br>FOR WHATEVER REASON, THEY COULDN'T BE FOUND IN THE LIST OF LOCATIONS<br><br>${lostTooltip}`.replace(
              /<br><br>$/,
              "",
            ),
            { maxWidth: 350 },
          );
        }
        marker.bindPopup(lostPopup.replace(/<br><br>$/, ""), { maxWidth: 350 });
      }

      if (radius > 0.001 && radiusCenter[0] > 0.001) {
        L.circle(radiusCenter, {
          color: "red",
          fillColor: "#f03",
          fillOpacity: 0,
          radius: radius * 1609,
        }).addTo(map);
      }

      if (radiusCenter[0] > 0.001) {
        const starIcon = L.icon({
          iconUrl: "/images/star_icon.png",
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });
        L.marker(radiusCenter, { icon: starIcon }).addTo(map);
      }
    };

    renderMap().catch((error) => {
      console.error(error);
    });

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [continentalUs, labels, positions, queryString, radius, radiusCenter, zoomOnRadius]);

  return <div className="map" ref={rootRef} style={{ height: `${mapHeight}px` }} />;
}
