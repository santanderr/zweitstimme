// FAKE DATA. Deterministic random numbers so the slider and map can be tested
// before the real pipeline exists. Delete this file when real results are loaded.
import type { Election, ElectionResults, Party, RegionId, RegionResult } from "../types";

export const IS_DEMO_DATA = true;

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function activeParties(parties: Party[], year: number): Party[] {
  // cdu/csu are members of the "union" aggregate, so they are not drawn separately
  const members = new Set(parties.flatMap((p) => p.aggregateOf ?? []));
  return parties.filter(
    (p) =>
      !members.has(p.id) &&
      p.foundingYear <= year &&
      (p.dissolvedYear === null || p.dissolvedYear >= year),
  );
}

export function makeDummyResults(
  election: Election,
  parties: Party[],
  regionIds: RegionId[],
): ElectionResults {
  const active = activeParties(parties, election.year);
  const results: RegionResult[] = regionIds.map((regionId) => {
    const rand = mulberry32(hash(`${election.id}:${regionId}`));
    const weights = active.map((p) => (p.colorKind === "neutral" ? 0.3 : 0.5 + rand() * 1.5));
    const total = weights.reduce((a, b) => a + b, 0);
    const valid = Math.round(500_000 + rand() * 1_500_000);
    const votes: Record<string, number> = {};
    active.forEach((p, i) => {
      votes[p.id] = Math.round((weights[i] / total) * valid);
    });
    return { regionId, eligible: Math.round(valid * (1.15 + rand() * 0.2)), voters: valid + 5000, valid, votes };
  });
  return { electionId: election.id, voteType: "second", results };
}
