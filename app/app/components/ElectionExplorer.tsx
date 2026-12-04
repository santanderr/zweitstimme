"use client";

import { useEffect, useMemo, useState } from "react";
import { Switch } from "@base-ui/react/switch";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import ElectionMap from "./ElectionMap";
import ElectionSlider from "@/app/components/slider";
import { loadAll, type LoadedData } from "../election-map/lib/data";
import { regionFeatures } from "../election-map/lib/geo";
import { sharesOf } from "../election-map/lib/colors";
import type { MapMetric, RegionId } from "../election-map/types";
import classes from "./ElectionExplorer.module.css";

const STEP_MS = 1500;

/** Holds all view state (election index, metric, selection). page.tsx stays a thin shell. */
export default function ElectionExplorer() {
  const [data, setData] = useState<LoadedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [metricKind, setMetricKind] = useState<"winner" | "share">("winner");
  const [sharePartyId, setSharePartyId] = useState("union");
  const [selected, setSelected] = useState<RegionId | null>(null);
  const [showCounties, setShowCounties] = useState(false);

  useEffect(() => {
    loadAll()
      .then(setData)
      .catch((e) => setError(String(e)));
  }, []);

  const last = (data?.elections.length ?? 1) - 1;

  // play: advance one election at a time, stop at the last one
  useEffect(() => {
    if (!playing || index >= last) return;
    const t = setTimeout(() => {
      const next = Math.min(index + 1, last);
      setIndex(next);
      if (next >= last) setPlaying(false);
    }, STEP_MS);
    return () => clearTimeout(t);
  }, [playing, index, last]);

  const election = data?.elections[index];
  const boundaries = data && election ? data.boundarySets[election.boundarySetId] : null;
  const results = data && election ? (data.results[election.id] ?? null) : null;

  const metric: MapMetric = useMemo(
    () => (metricKind === "winner" ? { kind: "winner" } : { kind: "share", partyId: sharePartyId }),
    [metricKind, sharePartyId],
  );

  const partyOptions = useMemo(() => {
    if (!data) return [];
    const members = new Set(data.parties.flatMap((p) => p.aggregateOf ?? []));
    return data.parties
      .filter((p) => !members.has(p.id) && p.colorKind !== "neutral")
      .map((p) => ({ value: p.id, label: p.abbreviation }));
  }, [data]);

  if (error) {
    return (
      <div className={classes.container}>
        <div className={classes.alert} role="alert">
          <p className={classes.alertTitle}>Could not load data</p>
          <p className={classes.muted}>{error}</p>
        </div>
      </div>
    );
  }
  if (!data || !election || !boundaries) {
    return (
      <div className={classes.container} style={{ paddingTop: "var(--space-8)", paddingBottom: "var(--space-8)" }}>
        <div className={classes.loader} role="status" aria-label="Loading" />
      </div>
    );
  }

  const partiesById = new Map(data.parties.map((p) => [p.id, p]));
  const selectedFeature = regionFeatures(boundaries).features.find(
    (f) => f.properties.regionId === selected,
  );
  const selectedResult = results?.results.find((r) => r.regionId === selected);

  function togglePlay() {
    if (!playing && index >= last) setIndex(0); // restart from the beginning
    setPlaying((p) => !p);
  }

  return (
    <div id="election-map" className={classes.container}>
      <div className={classes.stack}>
        <div className={classes.controls}>
          <ToggleGroup
            className={classes.toggleGroup}
            value={[metricKind]}
            onValueChange={(value) => {
              const next = value[0];
              if (next === "winner" || next === "share") setMetricKind(next);
            }}
          >
            <Toggle className={classes.toggle} value="winner">
              Winner
            </Toggle>
            <Toggle className={classes.toggle} value="share">
              Vote share
            </Toggle>
          </ToggleGroup>

          {metricKind === "share" && (
            <select
              className={classes.select}
              aria-label="Party"
              value={sharePartyId}
              onChange={(e) => setSharePartyId(e.target.value)}
            >
              {partyOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}

          <label className={classes.switchRow}>
            <Switch.Root
              className={classes.switchRoot}
              checked={showCounties}
              onCheckedChange={setShowCounties}
            >
              <Switch.Thumb className={classes.switchThumb} />
            </Switch.Root>
            <span>Counties</span>
          </label>
        </div>

        <ElectionSlider
          elections={data.elections}
          index={index}
          onChange={setIndex}
          playing={playing}
          onTogglePlay={togglePlay}
        />

        <div className={classes.grid}>
          <div>
            <ElectionMap
              background={data.boundarySets["germany-1990"]}
              boundaries={boundaries}
              results={results}
              parties={data.parties}
              metric={metric}
              selectedRegionId={selected}
              onSelect={setSelected}
              year={election.year}
              showCounties={showCounties}
            />
          </div>

          <div>
            <div className={classes.panel}>
              {!selected && <p className={classes.muted}>Click a state to see its results.</p>}
              {selected && (
                <div className={classes.panelStack}>
                  <h4 className={classes.panelTitle}>{selectedFeature?.properties.name ?? selected}</h4>
                  <p className={`${classes.muted} ${classes.small}`}>Bundestag {election.year}</p>
                  {!selectedResult && <p className={classes.muted}>No data for this region in this election.</p>}
                  {selectedResult && (
                    <>
                      <p className={classes.small}>
                        Turnout: {((selectedResult.voters / selectedResult.eligible) * 100).toFixed(1)}%
                      </p>
                      {Object.entries(sharesOf(selectedResult))
                        .sort((a, b) => b[1] - a[1])
                        .map(([id, share]) => (
                          <div key={id} className={classes.row}>
                            <p>{partiesById.get(id)?.abbreviation ?? id}</p>
                            <p>{(share * 100).toFixed(1)}%</p>
                          </div>
                        ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {showCounties && (
          <p className={`${classes.muted} ${classes.xs}`}>
            County borders: © GeoBasis-DE / BKG (2025)
          </p>
        )}
      </div>
    </div>
  );
}
