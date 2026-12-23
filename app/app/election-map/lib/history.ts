import type { RegionId } from "../types";

export interface HistoryNote {
  /** present-day state the note is about */
  regionId: RegionId;
  title: string;
  text: string;
  /** last election year the note applies to */
  until: number;
}

/** Where the map differs from the states that existed on election day, or a state is missing. */
const HISTORY_NOTES: HistoryNote[] = [
  {
    regionId: "08",
    title: "Baden-Württemberg",
    text: "Did not exist yet. Three states voted here: Württemberg-Baden, Baden and Württemberg-Hohenzollern. They merged on 25 April 1952 and are shown together.",
    until: 1949,
  },
  {
    regionId: "10",
    title: "Saarland",
    text: "Not part of the Federal Republic yet, so it did not vote. It joined on 1 January 1957 and first took part in the Bundestag election that year.",
    until: 1953,
  },
];

export const historyNotes = (year: number) => HISTORY_NOTES.filter((n) => year <= n.until);
