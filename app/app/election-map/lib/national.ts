import { landCode, type ElectionResults, type RegionId, type RegionResult } from "../types";

function sum(regionId: RegionId, results: RegionResult[]): RegionResult {
  const total: RegionResult = { regionId, eligible: 0, voters: 0, valid: 0, votes: {} };
  for (const r of results) {
    total.eligible += r.eligible;
    total.voters += r.voters;
    total.valid += r.valid;
    for (const [id, v] of Object.entries(r.votes)) total.votes[id] = (total.votes[id] ?? 0) + v;
  }
  return total;
}

/**
 * National result: the sum of all Länder. There is no separate national file; the sums match the
 * constituency totals exactly for every party and election.
 * Before 1990 this is the Federal Republic without West Berlin, which did not vote in Bundestag elections.
 */
export function nationalResult(results: ElectionResults | undefined): RegionResult | null {
  if (!results || results.results.length === 0) return null;
  return sum("DE", results.results);
}

/**
 * Länder results on present-day states, so the following election can be compared with them:
 * the three southwestern states of 1949 add up to Baden-Württemberg.
 */
export function onPresentStates(results: RegionResult[]): RegionResult[] {
  const byLand = new Map<RegionId, RegionResult[]>();
  for (const r of results) {
    const land = landCode(r.regionId);
    byLand.set(land, [...(byLand.get(land) ?? []), r]);
  }
  return [...byLand].map(([land, rows]) => sum(land, rows));
}
