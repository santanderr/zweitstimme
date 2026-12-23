import type { RegionId } from "../types";
import type { LngLat } from "./geo";

export interface HistoryNote {
  /** present-day state the note is about */
  regionId: RegionId;
  title: string;
  text: string;
  /** where the tile sits on the map */
  position?: LngLat;
  /** last election year the note applies to */
  until: number;
}

const EAST = "Not part of the Federal Republic. This area belonged to the Soviet occupation zone and, from October 1949, to the GDR. It first took part in the Bundestag election of 1990.";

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
  {
    regionId: "11",
    title: "Berlin",
    text: "Berlin was divided. West Berlin did not vote directly, its parliament sent delegates to the Bundestag instead. East Berlin did not take part.",
    until: 1987,
  },
  { regionId: "12", title: "Brandenburg", text: EAST, until: 1987 },
  { regionId: "13", title: "Mecklenburg-Vorpommern", text: EAST, until: 1987 },
  { regionId: "14", title: "Sachsen", text: EAST, until: 1987 },
  { regionId: "15", title: "Sachsen-Anhalt", text: EAST, until: 1987 },
  { regionId: "16", title: "Thüringen", text: EAST, until: 1987 },



];

export const historyNotes = (year: number) => HISTORY_NOTES.filter((n) => year <= n.until);
