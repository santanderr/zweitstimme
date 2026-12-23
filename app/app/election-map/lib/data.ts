import type { Topology } from "topojson-specification";
import type { BoundarySetId, Election, ElectionResults, Party } from "../types";

const cache = new Map<string, Promise<unknown>>();

function getJson<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(path)
      .then((r) => {
        if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
        return r.json();
      })
      .catch((e) => {
        cache.delete(path); // do not cache failures
        throw e;
      });
    cache.set(path, p);
  }
  return p as Promise<T>;
}

export const loadElections = () => getJson<Election[]>("/data/elections.json");
export const loadParties = () => getJson<Party[]>("/data/parties.json");
export const loadBoundarySet = (id: BoundarySetId) =>
  getJson<Topology>(`/data/boundaries/${id}.topo.json`);

export const loadResults = (electionId: string) =>
  getJson<ElectionResults>(`/data/results/${electionId}.json`);

/** Wahlkreis level: boundaries (~170 KB each) and results (~100 KB each) are loaded when the user switches to it. */
export const loadConstituencyResults = (electionId: string) =>
  getJson<ElectionResults>(`/data/results-wk/${electionId}.json`);

export interface LoadedData {
  elections: Election[];
  parties: Party[];
  boundarySets: Record<BoundarySetId, Topology>;
  /** results by election id */
  results: Record<string, ElectionResults>;
}

/** Boundaries (25-41 KB each) and results (a few KB per election) are small, so load everything up front. */
export async function loadAll(): Promise<LoadedData> {
  const [elections, parties, w49, w53, w57, g90] = await Promise.all([
    loadElections(),
    loadParties(),
    loadBoundarySet("west-1949"),
    loadBoundarySet("west-1953"),
    loadBoundarySet("west-1957"),
    loadBoundarySet("germany-1990"),
  ]);
  const resultList = await Promise.all(elections.map((e) => loadResults(e.id)));
  return {
    elections,
    parties,
    boundarySets: { "west-1949": w49, "west-1953": w53, "west-1957": w57, "germany-1990": g90 },
    results: Object.fromEntries(resultList.map((r) => [r.electionId, r])),
  };
}
