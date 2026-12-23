import { geoBounds, geoCentroid, geoContains, geoDistance } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry, Position } from "geojson";
import { landCode, type RegionId } from "../types";

export interface RegionProps {
  regionId: RegionId;
  name: string;
  /** Wahlkreis sets only: the 2-digit Land code. Länder sets carry it as the regionId. */
  landNr?: string | number;
}

export type RegionFeature = Feature<Geometry, RegionProps>;
/** [longitude, latitude] */
export type LngLat = [number, number];

/** The pipeline writes all regions into one TopoJSON object called "regions". */
export function regionFeatures(topo: Topology): FeatureCollection<Geometry, RegionProps> {
  return feature(topo, topo.objects.regions as GeometryCollection<RegionProps>);
}

export function regionIdsOf(topo: Topology): RegionId[] {
  return regionFeatures(topo).features.map((f) => f.properties.regionId);
}

const EARTH_RADIUS_KM = 6371;
/** Simplified borders differ a little between sets, so a point on the coast may fall just outside all regions. */
const SNAP_KM = 5;

const landOf = (f: RegionFeature) =>
  f.properties.landNr === undefined ? landCode(f.properties.regionId) : String(f.properties.landNr).padStart(2, "0");

function vertices(geometry: Geometry): Position[] {
  if (geometry.type === "Polygon") return geometry.coordinates.flat();
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flat(2);
  return [];
}

function kmToBorder(f: RegionFeature, point: LngLat): number {
  let best = Infinity;
  for (const v of vertices(f.geometry)) best = Math.min(best, geoDistance(point, v as LngLat));
  return best * EARTH_RADIUS_KM;
}

/**
 * The region that covers a place. Region ids are not stable across elections (Wahlkreise are renumbered),
 * so the selection is kept as a place and looked up in whichever set is on screen.
 * `land` is the present-day state of the place: snapping never crosses a state border, so a place in the
 * east does not end up in a western constituency before 1990.
 */
export function regionAt(
  regions: RegionFeature[],
  place: LngLat,
  land: string | undefined,
): RegionFeature | undefined {
  const hit = regions.find((f) => geoContains(f, place));
  if (hit) return hit;
  let best: RegionFeature | undefined;
  let bestKm = SNAP_KM;
  for (const f of regions) {
    if (landOf(f) !== land) continue;
    const km = kmToBorder(f, place);
    if (km < bestKm) {
      best = f;
      bestKm = km;
    }
  }
  return best;
}

/** A point well inside a region, for selections without a pointer position (keyboard, screen readers). */
export function pointInside(f: RegionFeature): LngLat {
  const centroid = geoCentroid(f) as LngLat;
  if (geoContains(f, centroid)) return centroid;
  // e.g. Brandenburg, whose centroid lies in Berlin: take the grid point farthest from the border.
  const [[west, south], [east, north]] = geoBounds(f);
  const steps = 16;
  let best = centroid;
  let bestKm = -1;
  for (let i = 1; i < steps; i++) {
    for (let j = 1; j < steps; j++) {
      const p: LngLat = [west + ((east - west) * i) / steps, south + ((north - south) * j) / steps];
      if (!geoContains(f, p)) continue;
      const km = kmToBorder(f, p);
      if (km > bestKm) {
        best = p;
        bestKm = km;
      }
    }
  }
  return best;
}
