"use client";

import { useEffect, useMemo, useState } from "react";
import { Switch } from "@base-ui/react/switch";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import ElectionMap from "./ElectionMap";
import ResultPanel from "./ResultPanel";
import ElectionSlider from "@/app/components/slider";
import { loadAll, loadBoundarySet, loadConstituencyResults, type LoadedData } from "../election-map/lib/data";
import { regionAt, regionFeatures, type LngLat } from "../election-map/lib/geo";
import { historyNotes } from "../election-map/lib/history";
import { nationalResult, onPresentStates } from "../election-map/lib/national";
import { CHANGE_SCALE_MAX, SHARE_SCALE_MAX, changeBaseColor, changeFill, shareFill } from "../election-map/lib/colors";
import type { ElectionResults, MapMetric, PreviousResults } from "../election-map/types";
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
  // The selection is the clicked place, not a region id: Wahlkreise are renumbered between elections, so an
  // id would silently point somewhere else. It stays fixed until the next click and is looked up per election.
  const [place, setPlace] = useState<LngLat | null>(null);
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
    if (!showConstituencies || !data) return;
    let cancelled = false;
    // The neighbouring elections are fetched too, so stepping and playing do not fall back to the Länder.
    for (const i of [index, index + 1, index - 1]) {
      const e = data.elections[i];
      const sid = e?.constituencySetId;
      if (!e || !sid) continue;
      const fail = (err: unknown) => {
        if (!cancelled && i === index) setError(String(err));
      };
      if (!wkBoundaries[sid]) {
        loadBoundarySet(sid)
          .then((t) => !cancelled && setWkBoundaries((m) => ({ ...m, [sid]: t })))
          .catch(fail);
      }
      if (!wkResults[e.id]) {
        loadConstituencyResults(e.id)
          .then((r) => !cancelled && setWkResults((m) => ({ ...m, [e.id]: r })))
          .catch(fail);
      }
    }
    return () => {
      cancelled = true;
    };
  }, [showConstituencies, data, index, wkBoundaries, wkResults]);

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

  // Present-day state of the place. Also names it in years when it was not part of the election.
  const today = useMemo(
    () => (data && place ? regionAt(regionFeatures(data.boundarySets["germany-1990"]).features, place, undefined) : undefined),
    [data, place],
  );
  const selectedFeature = useMemo(
    () =>
      boundaries && place
        ? regionAt(regionFeatures(boundaries).features, place, today?.properties.regionId)
        : undefined,
    [boundaries, place, today],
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
      <div className={classes.container}>
        <div className={classes.loader} role="status" aria-label="Loading" />
      </div>
    );
  }

  const partiesById = new Map(data.parties.map((p) => [p.id, p]));
  const selected = selectedFeature?.properties.regionId ?? null;
  const selectedResult = results?.results.find((r) => r.regionId === selected);

  // Previous election on the current regions, for the "Change" view and the panel deltas.
  // Wahlkreise: shipped with the results (official recomputation or identical division).
  // Länder: the region ids are stable, except that the three southwestern states of 1949 are added up for 1953.
  const previousElection = index > 0 ? data.elections[index - 1] : undefined;
  const previousLanderResults = previousElection ? data.results[previousElection.id] : undefined;
  const previous: PreviousResults | null = constituencyView
    ? (wkResult?.previous ?? null)
    : previousElection && previousLanderResults
      ? { year: previousElection.year, basis: "same-division", results: onPresentStates(previousLanderResults.results) }
      : null;
  const selectedPrevious = previous?.results.find((r) => r.regionId === selected);
  const metricParty = partiesById.get(sharePartyId);

  const national = nationalResult(data.results[election.id]);
  const previousNational = nationalResult(previousLanderResults);
  const unification = election.boundarySetId === "germany-1990" && previousElection?.boundarySetId !== "germany-1990";

  function togglePlay() {
    if (!playing && index >= last) setIndex(0); // restart from the beginning
    setPlaying((p) => !p);
  }

  const mapNotes = historyNotes(election.year);
  const placeNote = mapNotes.find((n) => n.regionId === today?.properties.regionId);

  const notes = (
    <>
      <p>Results: Die Bundeswahlleiterin, second votes{election.singleVote && " (1949: single vote)"}.</p>
      {election.boundarySetId !== "germany-1990" && (
        <p>Before 1990, Germany overall means West Germany without West Berlin, which did not vote in Bundestag elections.</p>
      )}
      {election.boundarySetId === "west-1949" && !constituencyView && (
        <p>
          Borders between Württemberg-Baden, Baden and Württemberg-Hohenzollern: derived from the 1949 constituencies
          by ZEIT ONLINE, CC BY-SA 4.0. Not official.
        </p>
      )}
      {election.year === 1990 && (
        <p>
          Grüne: the West German Greens (3.8% nationwide) and the East German list Bündnis 90/Grüne (1.2%) ran
          separately in 1990 and are counted together here.
        </p>
      )}
      {unification && <p>Germany overall is compared with the {previousElection?.year} result of West Germany.</p>}
      {constituencyView && (
        <p>
          Constituency borders:{" "}
          {election.year < 1998
            ? "ZEIT ONLINE, CC BY-SA 4.0. Digitised from maps, not official, positions may be off by up to a few kilometres."
            : "Die Bundeswahlleiterin."}
        </p>
      )}
      {constituencyView && previous?.basis === "vorperiode" && (
        <p>
          Change: previous result ({previous.year}) as recomputed by the Bundeswahlleiterin for the current
          constituencies.
        </p>
      )}
      {constituencyView && previous?.basis === "estimated" && (
        <p>
          Change: the {previous.year} result is an estimate, distributed over the current constituencies by area
          overlap. Treat small differences with caution, especially where constituencies were redrawn.
        </p>
      )}
      {place && constituencyView && (
        <p>The selection follows the place you clicked, so the constituency can change from election to election.</p>
      )}
    </>
  );

  return (
    <div id="election-map" className={classes.screen}>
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
            onCheckedChange={setShowConstituencies}
          >
            <Switch.Thumb className={classes.switchThumb} />
          </Switch.Root>
          <span>Constituencies</span>
        </label>

        {showConstituencies && !constituencyView && (
          <span className={classes.muted} role="status">
            Loading constituencies…
          </span>
        )}
      </div>

      <div className={classes.map}>
        {metricKind !== "winner" && metricParty && (
          <div className={classes.legend}>
            <p className={classes.legendTitle}>
              {metricParty.abbreviation}
              {metricKind === "change" && previous ? ` vs. ${previous.year}` : ""}
            </p>
            {metricKind === "change" && !previous ? (
              <p className={classes.muted}>No earlier result to compare with</p>
            ) : (
              <>
                <div className={classes.legendScale}>
                  <div
                    className={classes.legendBar}
                    aria-hidden="true"
                    style={{
                      background:
                        metricKind === "change"
                          ? `linear-gradient(to top in oklab, ${changeFill(-CHANGE_SCALE_MAX, changeBaseColor(metricParty))}, ${changeBaseColor(metricParty)} 50%, ${changeFill(CHANGE_SCALE_MAX, changeBaseColor(metricParty))})`
                          : `linear-gradient(to top, ${shareFill(0, metricParty.color)}, ${shareFill(SHARE_SCALE_MAX, metricParty.color)})`,
                    }}
                  />
                  <div className={classes.legendLabels}>
                    {metricKind === "change" ? (
                      <>
                        <span>+{CHANGE_SCALE_MAX} pts</span>
                        <span>±0</span>
                        <span>−{CHANGE_SCALE_MAX} pts</span>
                      </>
                    ) : (
                      <>
                        <span>{SHARE_SCALE_MAX * 100}%+</span>
                        <span>0%</span>
                      </>
                    )}
                  </div>
                </div>
                {metricKind === "change" && (
                  <p className={classes.legendEmpty}>
                    <span className={classes.legendSwatch} aria-hidden /> No comparison
                  </p>
                )}
              </>
            )}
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
          onSelect={setPlace}
          notes={mapNotes}
          fine={constituencyView}
        />
      </div>

      <div className={classes.slider}>
        <ElectionSlider
          elections={data.elections}
          index={index}
          onChange={setIndex}
          playing={playing}
          onTogglePlay={togglePlay}
        />
      </div>

      {/* data-lenis-prevent: lets the panel scroll on its own on very low screens */}
      <section className={classes.panel} aria-label="Result" aria-live={playing ? "off" : "polite"} data-lenis-prevent>
        {place ? (
          <ResultPanel
            title={selectedFeature?.properties.name ?? today?.properties.name ?? "Selected place"}
            year={election.year}
            result={selectedResult ?? null}
            previous={selectedPrevious}
            previousLabel={previous ? String(previous.year) : undefined}
            previousYear={previous?.year}
            estimated={previous?.basis === "estimated"}
            national={national}
            partiesById={partiesById}
            hint=""
            onBack={() => setPlace(null)}
            emptyText={
              selectedFeature
                ? "No data for this region in this election."
                : placeNote?.text ?? `This place was not part of the ${election.year} Bundestag election.`
            }
            notes={notes}
          />
        ) : (
          <ResultPanel
            title="Germany"
            year={election.year}
            result={national}
            previous={previousNational ?? undefined}
            previousLabel={previousElection ? `${previousElection.year}${unification ? " (West)" : ""}` : undefined}
            previousYear={previousElection?.year}
            partiesById={partiesById}
            hint={`Click a ${constituencyView ? "constituency" : "state"} to see its result`}
            emptyText="No national result for this election."
            notes={notes}
          />
        )}
      </section>
    </div>
  );
}
