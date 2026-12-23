"use client";

import { useMemo, useRef, type MouseEvent } from "react";
import { geoContains, geoMercator, geoPath } from "d3-geo";
import type { Topology } from "topojson-specification";
import type { ElectionResults, MapMetric, Party, PreviousResults, RegionId } from "../election-map/types";
import { pointInside, regionFeatures, type LngLat, type RegionFeature } from "../election-map/lib/geo";
import { changeInPoints, formatChange, regionFill, sharesOf, winnerId } from "../election-map/lib/colors";
import type { HistoryNote } from "../election-map/lib/history";
import MapNote from "./MapNote";
import classes from "./ElectionMap.module.css";


const WIDTH = 512;
const HEIGHT = 600;

interface Props {
  /** germany-1990: defines the framing and is drawn hatched as the "no data" background */
  background: Topology;
  /** boundary set of the current election */
  boundaries: Topology;
  results: ElectionResults | null;
  /** previous election on the same regions; only used by the "change" metric */
  previous?: PreviousResults | null;
  parties: Party[];
  metric: MapMetric;
  selectedRegionId: RegionId | null;
  /** Reports the selected place, not a region id; null clears the selection. */
  onSelect: (place: LngLat | null) => void;
  notes?: HistoryNote[];
  /** constituency view: 250-330 regions, so draw hairline borders */
  fine?: boolean;
}

export default function ElectionMap({
  background,
  boundaries,
  results,
  previous = null,
  parties,
  metric,
  selectedRegionId,
  onSelect,
  notes = [],
  fine = false,
}: Props) {
  // Fit the projection to the background only, so the map does not jump between elections.
  const { path, projection, backgroundFeatures } = useMemo(() => {
    const bg = regionFeatures(background);
    const projection = geoMercator().fitExtent(
      [
        [8, 8],
        [WIDTH - 8, HEIGHT - 8],
      ],
      bg,
    );
    return { path: geoPath(projection), projection, backgroundFeatures: bg.features };
  }, [background]);

  const regions = useMemo(() => regionFeatures(boundaries).features, [boundaries]);
  const partiesById = useMemo(() => new Map(parties.map((p) => [p.id, p])), [parties]);
  const byRegion = useMemo(
    () => new Map((results?.results ?? []).map((r) => [r.regionId, r])),
    [results],
  );

  const prevByRegion = useMemo(
    () => new Map((previous?.results ?? []).map((r) => [r.regionId, r])),
    [previous],
  );

  const svgRef = useRef<SVGSVGElement>(null);
  const selectedFeature = regions.find((f) => f.properties.regionId === selectedRegionId);

  function placeOf(e: MouseEvent): LngLat | null {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix) return null;
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    return (projection.invert?.([x, y]) as LngLat | undefined) ?? null;
  }

  function selectRegion(f: RegionFeature, clicked: LngLat | null) {
    if (f.properties.regionId === selectedRegionId) return onSelect(null);
    // Clicks on the border stroke, and clicks fired by assistive tech, can lie outside the region.
    onSelect(clicked && geoContains(f, clicked) ? clicked : pointInside(f));
  }

  function describe(regionId: RegionId, name: string): string {
    const r = byRegion.get(regionId);
    if (!r) return `${name}: no data`;
    if (metric.kind === "winner") {
      const w = winnerId(r, partiesById);
      return `${name}: ${w ? (partiesById.get(w)?.abbreviation ?? w) : "no winner"}`;
    }
    if (metric.kind === "change") {
      const d = changeInPoints(r, prevByRegion.get(regionId), metric.partyId, partiesById, previous?.year);
      return `${name}: ${d === null ? "no comparison" : `${formatChange(d)} points`}`;
    }
    const share = sharesOf(r)[metric.partyId] ?? 0;
    return `${name}: ${(share * 100).toFixed(1)}%`;
  }

  return (
    // The stage has the exact shape of the viewBox, so notes can be placed in percent of the map.
    <div className={classes.frame} onClick={() => onSelect(null)}>
      <div className={classes.stage}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="group"
          className={fine ? `${classes.map} ${classes.fine}` : classes.map}
          aria-label={fine ? "Map of German constituencies" : "Map of German states"}
        >
          <defs>
            <pattern
              id="no-data-hatch"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="6" height="6" style={{ fill: "var(--hatch-bg)" }} />
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                style={{ stroke: "var(--hatch-line)", strokeWidth: 1.5 }}
              />
            </pattern>
          </defs>

          {/* background: today's Germany, hatched = "no data" */}
          <g
            aria-hidden="true"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(placeOf(e));
            }}
          >
            {backgroundFeatures.map((f) => (
              <path
                key={f.properties.regionId}
                d={path(f) ?? undefined}
                style={{ fill: "url(#no-data-hatch)", stroke: "var(--line)", strokeWidth: 0.5 }}
              />
            ))}
          </g>

          {/* regions that exist in this election's boundary set */}
          <g>
            {regions.map((f) => {
              const { regionId, name } = f.properties;
              const selected = regionId === selectedRegionId;
              const label = describe(regionId, name);
              return (
                <path
                  key={regionId}
                  d={path(f) ?? undefined}
                  className={classes.region}
                  role="button"
                  aria-label={label}
                  aria-pressed={selected}
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectRegion(f, placeOf(e));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      selectRegion(f, null);
                    }
                  }}
                  style={{ fill: regionFill(byRegion.get(regionId), metric, partiesById, prevByRegion.get(regionId), previous?.year) }}
                >
                  <title>{label}</title>
                </path>
              );
            })}
          </g>

          {/* drawn last, so neighbouring regions do not cover the outline */}
          {selectedFeature && (
            <g aria-hidden="true">
              <path d={path(selectedFeature) ?? undefined} className={`${classes.selected} ${classes.halo}`} />
              <path d={path(selectedFeature) ?? undefined} className={classes.selected} />
            </g>
          )}
        </svg>
        {notes.map((note) => {
          if (!note.position) return null;
          const [x, y] = projection(note.position) ?? [0, 0];
          return <MapNote key={note.regionId} note={note} x={x / WIDTH} y={y / HEIGHT} />;
        })}
      </div>
    </div>
  );
}
