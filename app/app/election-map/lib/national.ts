import type { ElectionResults, RegionResult } from "../types";

/**
 * National result: the sum of all Länder. There is no separate national file; the sums match the
 * constituency totals exactly for every party and election.
 * Before 1990 this is the Federal Republic without West Berlin, which did not vote in Bundestag elections.
 */
export function nationalResult(results: ElectionResults | undefined): RegionResult | null {
  if (!results || results.results.length === 0) return null;
  const total: RegionResult = { regionId: "DE", eligible: 0, voters: 0, valid: 0, votes: {} };
  for (const r of results.results) {
    total.eligible += r.eligible;
    total.voters += r.voters;
    total.valid += r.valid;
    for (const [id, v] of Object.entries(r.votes)) total.votes[id] = (total.votes[id] ?? 0) + v;
  }
  return total;
}
