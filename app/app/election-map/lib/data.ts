import type { Topology } from "topojson-specification";
import type { BoundarySetId, Election, Party } from "../types";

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

export interface LoadedData {
  elections: Election[];
  parties: Party[];
  boundarySets: Record<BoundarySetId, Topology>;
}

/** The three boundary sets are only 25-41 KB each, so load them all up front. */
export async function loadAll(): Promise<LoadedData> {
  const [elections, parties, w49, w57, g90] = await Promise.all([
    loadElections(),
    loadParties(),
    loadBoundarySet("west-1949"),
    loadBoundarySet("west-1957"),
    loadBoundarySet("germany-1990"),
  ]);
  return {
    elections,
    parties,
    boundarySets: { "west-1949": w49, "west-1957": w57, "germany-1990": g90 },
  };
}
