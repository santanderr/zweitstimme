"use client";

import { useEffect, useMemo, useState } from "react";
import type { geoPath } from "d3-geo";
import type { Topology } from "topojson-specification";
import { regionFeatures } from "../election-map/lib/geo";

// One fetch per election year, so moving the slider back and forth is instant.
const cache = new Map<number, Topology>();

interface Props {
    path: ReturnType<typeof geoPath>;
    year: number;
    visible: boolean;
}

export default function KreiseLayer({ path, year, visible }: Props) {
    const [data, setData] = useState<Topology | null>(null);

    useEffect(() => {
        if (!visible) return;
        const hit = cache.get(year);
        if (hit) {
            setData(hit);
            return;
        }
        setData(null); // never show another year's borders while loading
        let cancelled = false;
        fetch(`/data/kreise/${year}.json`)
            .then((r) => (r.ok ? r.json() : null))
            .then((json) => {
                if (cancelled) return;
                if (json) cache.set(year, json);
                setData(json);
            })
            .catch(() => {
                if (!cancelled) setData(null);
            });
        return () => {
            cancelled = true;
        };
    }, [visible, year]);

    // All counties as one path: one DOM element instead of ~400.
    const d = useMemo(
        () =>
            data
                ? regionFeatures(data)
                    .features.map((f) => path(f) ?? "")
                    .join("")
                : "",
        [data, path],
    );

    if (!visible || !d) return null;

    return (
        <g aria-hidden="true">
            <path
                d={d}
                fill="none"
                vectorEffect="non-scaling-stroke"
                style={{
                    stroke: "var(--ink)",
                    strokeOpacity: 0.25,
                    strokeWidth: 0.5,
                    pointerEvents: "none",
                }}
            />
        </g>
    );
}