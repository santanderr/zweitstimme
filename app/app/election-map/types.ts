// src/election-map/types.ts
// Single source of truth for all data shapes (REQUIREMENTS.md, NFR-5).

export type Locale = "de" | "en";
export type LocalizedText = Record<Locale, string>;

/**
 * Region IDs are strings because leading zeros matter.
 * Current states use the official 2-digit codes ("01" Schleswig-Holstein ... "16" Thüringen).
 * The three southwestern states of 1949 are "08-wb", "08-ba" and "08-wh". A Länder id always starts
 * with the code of the present-day state (see landCode).
 */
export type RegionId = string;
export type PartyId = string;
/** Länder sets, plus one "wk-<year>" Wahlkreis set per constituency division (see pipeline/build-wahlkreise.py). */
export type BoundarySetId = "west-1949" | "west-1953" | "west-1957" | "germany-1990" | `wk-${number}`;

// v1 covers Bundestag elections only. Widen this later (Landtag, Europa).
export type ElectionType = "bundestag";
export type VoteType = "first" | "second"; // Erststimme / Zweitstimme

export interface SourceRef {
    name: string; // e.g. "Bundeswahlleiterin"
    url: string;
    retrievedAt: string | null; // ISO date, "2026-11-18"; null until the pipeline has fetched it
    license?: string;
}

export interface BoundarySet {
    id: BoundarySetId;
    label: LocalizedText;
    file: string; // path to the TopoJSON, relative to /data/boundaries
    regionIds: RegionId[]; // regions that exist in this set
}

export interface Election {
    id: string; // "bundestag-1972"
    type: ElectionType;
    year: number;
    date: string; // ISO, "1972-11-19"
    boundarySetId: BoundarySetId; // Länder level
    constituencySetId?: BoundarySetId; // Wahlkreis level ("wk-<year>"), loaded on demand
    singleVote: boolean; // true for 1949: one vote, stored as the party vote
    source: SourceRef;
}

export type PartyColorKind = "party" | "neutral";

export interface Party {
    id: PartyId; // stable slug, e.g. "linke"
    abbreviation: string;
    name: LocalizedText;
    foundingYear: number;
    dissolvedYear: number | null;
    predecessors: PartyId[]; // PDS -> Linke: keeps one continuous series
    historicalNames?: { from: number; to?: number; name: string }[];
    history?: LocalizedText; // short background, shown with the party name
    aggregateOf?: PartyId[]; // e.g. a combined "union" of cdu + csu (open item S-4)
    color: string; // hex
    colorKind: PartyColorKind; // "neutral" parties use the grayscale scale
}

export interface RegionResult {
    regionId: RegionId;
    eligible: number;
    voters: number;
    valid: number;
    votes: Record<PartyId, number>; // absolute votes, shares are computed client-side
}

/** What the "Change" view needs from the previous election: shares only, so no turnout. */
export type PreviousRegionResult = Pick<RegionResult, "regionId" | "valid" | "votes">;

export interface PreviousResults {
    year: number; // year of the previous election
    /**
     * "same-division": the previous election used the same regions.
     * "vorperiode": the Bundeswahlleiterin recomputed the previous result for this election's Wahlkreise.
     * "estimated": the previous result distributed over this election's Wahlkreise by area overlap (approximate).
     */
    basis: "same-division" | "vorperiode" | "estimated";
    results: PreviousRegionResult[];
}

export interface ElectionResults {
    electionId: string;
    voteType: VoteType; // default: "second"
    results: RegionResult[]; // only regions that have data
    /** Wahlkreis files only; the Länder view derives this from the preceding election. */
    previous?: PreviousResults;
}

/** Present-day state of a Länder region id: "08-wb" -> "08". Not for Wahlkreis ids, which are plain numbers. */
export const landCode = (regionId: RegionId): RegionId => regionId.slice(0, 2);

// --- Derived helpers (client side) ---

export type MapMetric =
    | { kind: "winner" }
    | { kind: "share"; partyId: PartyId }
    | { kind: "change"; partyId: PartyId }; // gain/loss in percentage points vs the previous election

export type RegionStatus = "data" | "no-data";