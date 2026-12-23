"use client";

import { useEffect, useMemo, useState } from "react";
import { Switch } from "@base-ui/react/switch";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import ElectionMap from "./ElectionMap";
import ElectionSlider from "@/app/components/slider";
import { loadAll, loadBoundarySet, loadConstituencyResults, type LoadedData } from "../election-map/lib/data";
import { regionFeatures } from "../election-map/lib/geo";
import { CHANGE_SCALE_MAX, changeBaseColor, changeFill, changeInPoints, formatChange, sharesOf } from "../election-map/lib/colors";
import type { ElectionResults, MapMetric, PreviousResults, RegionId } from "../election-map/types";
import type { Topology } from "topojson-specification";
import classes from "./ElectionExplorer.module.css";

const STEP_MS = 1500;

/** Holds all view state (election index, metric, selection). page.tsx stays a thin shell. */
export default function ElectionExplorer() {
  const [data, setData] = useState<LoadedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [metricKind, setMetricKind] = useState<"winner" | "share" | "change">("winner");
  const [sharePartyId, setSharePartyId] = useState("union");
  const [selected, setSelected] = useState<RegionId | null>(null);
  const [showConstituencies, setShowConstituencies] = useState(false);
  // Wahlkreis data is loaded on demand and kept, so moving the slider back and forth stays instant.
  const [wkBoundaries, setWkBoundaries] = useState<Record<string, Topology>>({});
  const [wkResults, setWkResults] = useState<Record<string, ElectionResults>>({});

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

  const setId = election?.constituencySetId;
  const electionId = election?.id;
  useEffect(() => {
    if (!showConstituencies || !setId || !electionId) return;
    let cancelled = false;
    const sid = setId as `wk-${number}`;
    if (!wkBoundaries[sid]) {
      loadBoundarySet(sid)
        .then((t) => !cancelled && setWkBoundaries((m) => ({ ...m, [sid]: t })))
        .catch((e) => !cancelled && setError(String(e)));
    }
    if (!wkResults[electionId]) {
      loadConstituencyResults(electionId)
        .then((r) => !cancelled && setWkResults((m) => ({ ...m, [electionId]: r })))
        .catch((e) => !cancelled && setError(String(e)));
    }
    return () => {
      cancelled = true;
    };
  }, [showConstituencies, setId, electionId, wkBoundaries, wkResults]);

  // Constituency view once its data has arrived; until then the Länder view stays on screen.
  const wkBoundary = setId ? wkBoundaries[setId] : undefined;
  const wkResult = electionId ? wkResults[electionId] : undefined;
  const constituencyView = showConstituencies && !!wkBoundary && !!wkResult;
  const boundaries =
    data && election ? (constituencyView ? wkBoundary! : data.boundarySets[election.boundarySetId]) : null;
  const results = data && election ? (constituencyView ? wkResult! : (data.results[election.id] ?? null)) : null;

  const metric: MapMetric = useMemo(
    () => (metricKind === "winner" ? { kind: "winner" } : { kind: metricKind, partyId: sharePartyId }),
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

  // Previous election on the current regions, for the "Change" view and the panel deltas.
  // Wahlkreise: shipped with the results (official recomputation or identical division).
  // Länder: the region ids are stable across all Länder sets, so the preceding election is used as is.
  const previousElection = index > 0 ? data.elections[index - 1] : undefined;
  const previousLanderResults = previousElection ? data.results[previousElection.id] : undefined;
  const previous: PreviousResults | null = constituencyView
    ? (wkResult?.previous ?? null)
    : previousElection && previousLanderResults
      ? { year: previousElection.year, basis: "same-division", results: previousLanderResults.results }
      : null;
  const selectedPrevious = previous?.results.find((r) => r.regionId === selected);
  const metricParty = partiesById.get(sharePartyId);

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
              if (next === "winner" || next === "share" || next === "change") setMetricKind(next);
            }}
          >
            <Toggle className={classes.toggle} value="winner">
              Winner
            </Toggle>
            <Toggle className={classes.toggle} value="share">
              Vote share
            </Toggle>
            <Toggle className={classes.toggle} value="change">
              Change
            </Toggle>
          </ToggleGroup>

          {metricKind !== "winner" && (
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
              checked={showConstituencies}
              onCheckedChange={(on) => {
                setShowConstituencies(on);
                setSelected(null); // Länder and Wahlkreis ids differ
              }}
            >
              <Switch.Thumb className={classes.switchThumb} />
            </Switch.Root>
            <span>Constituencies</span>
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
            {metricKind === "change" && (
              <div className={classes.legend}>
                <div
                  className={classes.legendBar}
                  aria-hidden="true"
                  style={
                    metricParty
                      ? {
                          background: `linear-gradient(to right in oklab, ${changeFill(-CHANGE_SCALE_MAX, changeBaseColor(metricParty))}, ${changeBaseColor(metricParty)} 50%, ${changeFill(CHANGE_SCALE_MAX, changeBaseColor(metricParty))})`,
                        }
                      : undefined
                  }
                />
                <div className={classes.legendLabels}>
                  <span>−{CHANGE_SCALE_MAX} pts or more</span>
                  <span>no change</span>
                  <span>+{CHANGE_SCALE_MAX} pts or more</span>
                </div>
                <p className={`${classes.muted} ${classes.xs}`} role="status">
                  {metricParty?.abbreviation ?? sharePartyId}, change in vote share
                  {previous ? ` vs. ${previous.year}` : ""}.{" "}
                  {!previous && "No earlier election to compare with in this view. "}
                  Dark gray: no comparison possible (region or party did not exist in the previous election).
                </p>
              </div>
            )}
            <ElectionMap
              background={data.boundarySets["germany-1990"]}
              boundaries={boundaries}
              results={results}
              previous={previous}
              parties={data.parties}
              metric={metric}
              selectedRegionId={selected}
              onSelect={setSelected}
              fine={constituencyView}
            />
          </div>

          <div>
            <div className={classes.panel}>
              {!selected && (
                <p className={classes.muted}>
                  Click a {constituencyView ? "constituency" : "state"} to see its results.
                </p>
              )}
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
                      {previous && selectedPrevious && (
                        <p className={`${classes.muted} ${classes.xs}`}>Change in points vs. {previous.year}</p>
                      )}
                      {Object.entries(sharesOf(selectedResult))
                        .sort((a, b) => b[1] - a[1])
                        .map(([id, share]) => (
                          <div key={id} className={classes.row}>
                            <p>{partiesById.get(id)?.abbreviation ?? id}</p>
                            <p>
                              {(share * 100).toFixed(1)}%
                              {(() => {
                                const d = changeInPoints(
                                  selectedResult,
                                  selectedPrevious,
                                  id,
                                  partiesById,
                                  previous?.year,
                                );
                                return d === null ? null : (
                                  <span className={d >= 0 ? classes.gain : classes.loss}> {formatChange(d)}</span>
                                );
                              })()}
                            </p>
                          </div>
                        ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {showConstituencies && !constituencyView && (
          <p className={`${classes.muted} ${classes.xs}`} role="status">
            Loading constituencies…
          </p>
        )}
        {constituencyView && (
          <p className={`${classes.muted} ${classes.xs}`}>
            Constituency results: Die Bundeswahlleiterin. Borders: Die Bundeswahlleiterin (from 1998)
            {election.year < 1998 &&
              "; ZEIT ONLINE, CC BY-SA 4.0 (before 1998: digitised from maps, not official, positions may be off by up to a few kilometres)"}
            .
            {previous?.basis === "vorperiode" &&
              ` Change: previous result (${previous.year}) as recomputed by the Bundeswahlleiterin for the current constituencies.`}
            {previous?.basis === "estimated" &&
              ` Change: the ${previous.year} result is an estimate, distributed over the current constituencies by area overlap. Treat small differences with caution, especially where constituencies were redrawn.`}
            {!previous && " No comparison available for this election in the constituency view; use the states view."}
          </p>
        )}
      </div>
    </div>
  );
}
