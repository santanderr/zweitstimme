import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { FeatureCollection, Geometry } from "geojson";
import type { RegionId } from "../types";

export interface RegionProps {
  regionId: RegionId;
  name: string;
}

/** The pipeline writes all regions into one TopoJSON object called "regions". */
export function regionFeatures(topo: Topology): FeatureCollection<Geometry, RegionProps> {
  return feature(topo, topo.objects.regions as GeometryCollection<RegionProps>);
}

export function regionIdsOf(topo: Topology): RegionId[] {
  return regionFeatures(topo).features.map((f: { properties: { regionId: any; }; }) => f.properties.regionId);
}
