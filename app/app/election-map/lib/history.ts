import type { RegionId } from "../types";
import type { LngLat } from "./geo";

export interface HistoryNote {
  /** present-day state the note is about */
  regionId: RegionId;
  title: string;
  text: string;
  /** where the tile sits on the map */
  position: LngLat;
  /** last election year the note applies to */
  until: number;
}

/** States that did not exist yet, or were not part of the election. */
const HISTORY_NOTES: HistoryNote[] = [
  {
    regionId: "08",
    title: "Baden-Württemberg",
    text: "In 1949 there were three states here: Württemberg-Baden, Baden and Württemberg-Hohenzollern. They merged into Baden-Württemberg on 25 April 1952.",
    position: [9.15, 48.78],
    until: 1949,
  },
  {
    regionId: "10",
    title: "Saarland",
    text: "Not part of the Federal Republic yet, so it did not vote. It joined on 1 January 1957 and first took part in the Bundestag election that year.",
    position: [6.3, 49.14], // just outside, the Saarland is hardly larger than the tile
    until: 1953,
  },
];

export const historyNotes = (year: number) => HISTORY_NOTES.filter((n) => year <= n.until);
