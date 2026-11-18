import type { MapMetric, PartyId, Party, RegionResult } from "../types";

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

export function regionFill(
  r: RegionResult | undefined,
  metric: MapMetric,
  partiesById: Map<PartyId, Party>,
): string {
  if (!r) return NO_DATA;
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
