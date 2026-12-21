import type { MapMetric, PartyId, Party, PreviousRegionResult, RegionResult } from "../types";

const NO_DATA = "var(--track)";
const EMPTY = "var(--surface)";
/** Vote share that maps to the full party color in "share" mode. Add a legend before changing it. */
const SHARE_SCALE_MAX = 0.6;

export function sharesOf(r: RegionResult): Record<PartyId, number> {
  const out: Record<PartyId, number> = {};
  for (const [id, v] of Object.entries(r.votes)) out[id] = r.valid > 0 ? v / r.valid : 0;
  return out;
}

/** Winner among real parties; the neutral "others" bucket never wins. */
export function winnerId(r: RegionResult, partiesById: Map<PartyId, Party>): PartyId | null {
  let best: PartyId | null = null;
  let bestVotes = -1;
  for (const [id, v] of Object.entries(r.votes)) {
    if (partiesById.get(id)?.colorKind === "neutral") continue;
    if (v > bestVotes) {
      best = id;
      bestVotes = v;
    }
  }
  return best;
}

/** Percentage-point change at which the "change" colors reach full strength. The legend uses the same value. */
export const CHANGE_SCALE_MAX = 12;
/** Chroma kept at "no change", relative to the party color. */
const CENTER_CHROMA = 0.7;
/** Share of the center chroma that is drained at the full-scale loss. */
const LOSS_DESATURATION = 0.9;

/** Votes of a party in a result, including its predecessors (PDS -> Linke) so the series stays continuous. */
function votesWithPredecessors(
  votes: Record<PartyId, number>,
  partyId: PartyId,
  partiesById: Map<PartyId, Party>,
  seen = new Set<PartyId>(),
): number {
  if (seen.has(partyId)) return 0;
  seen.add(partyId);
  let sum = votes[partyId] ?? 0;
  for (const pred of partiesById.get(partyId)?.predecessors ?? []) {
    sum += votesWithPredecessors(votes, pred, partiesById, seen);
  }
  return sum;
}

/**
 * Change in percentage points for one party, or null when there is nothing to compare with
 * (no previous result, or the party did not exist at the previous election).
 */
export function changeInPoints(
  r: RegionResult | undefined,
  prev: PreviousRegionResult | undefined,
  partyId: PartyId,
  partiesById: Map<PartyId, Party>,
  previousYear: number | undefined,
): number | null {
  const party = partiesById.get(partyId);
  if (!r || !prev || !party || r.valid <= 0 || prev.valid <= 0) return null;
  // A party founded after the previous election has no earlier result (unless a predecessor carries the series).
  if (previousYear !== undefined && party.foundingYear > previousYear && party.predecessors.length === 0) return null;
  const now = votesWithPredecessors(r.votes, partyId, partiesById) / r.valid;
  const before = votesWithPredecessors(prev.votes, partyId, partiesById) / prev.valid;
  return (now - before) * 100;
}

/**
 * Party-colored change scale, driven by saturation (OKLCH chroma) at constant lightness and hue:
 * no change = the party color slightly softened, losses drain the color towards gray, gains build it up
 * to the full party color. The softened center leaves headroom for gains: strong party colors are
 * already at the edge of the screen gamut and could not get any more saturated.
 */
export function changeFill(delta: number | null, partyColor: string): string {
  if (delta === null) return NO_DATA;
  const t = Math.min(Math.abs(delta) / CHANGE_SCALE_MAX, 1);
  const chroma = delta < 0 ? CENTER_CHROMA * (1 - LOSS_DESATURATION * t) : CENTER_CHROMA + (1.1 - CENTER_CHROMA) * t;
  return `oklch(from ${partyColor} l calc(c * ${chroma.toFixed(3)}) h)`;
}

export function formatChange(delta: number): string {
  const v = Math.abs(delta) < 0.05 ? 0 : delta;
  return `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(1)}`;
}

export function regionFill(
  r: RegionResult | undefined,
  metric: MapMetric,
  partiesById: Map<PartyId, Party>,
  prev?: PreviousRegionResult,
  previousYear?: number,
): string {
  if (!r) return NO_DATA;
  if (metric.kind === "change") {
    const color = partiesById.get(metric.partyId)?.color;
    return color ? changeFill(changeInPoints(r, prev, metric.partyId, partiesById, previousYear), color) : NO_DATA;
  }
  if (metric.kind === "winner") {
    const w = winnerId(r, partiesById);
    return (w && partiesById.get(w)?.color) || NO_DATA;
  }
  const party = partiesById.get(metric.partyId);
  if (!party || r.valid <= 0) return NO_DATA;
  const share = (r.votes[metric.partyId] ?? 0) / r.valid;
  const pct = Math.round(Math.min(share / SHARE_SCALE_MAX, 1) * 100);
  return `color-mix(in srgb, ${party.color} ${pct}%, ${EMPTY})`;
}
