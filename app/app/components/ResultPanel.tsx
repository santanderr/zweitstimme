"use client";

import { Popover } from "@base-ui/react/popover";
import { IconArrowLeft, IconInfoCircle } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { changeInPoints, formatChange, sharesOf } from "../election-map/lib/colors";
import type { Party, PartyId, PreviousRegionResult, RegionResult } from "../election-map/types";
import PartyName from "./PartyName";
import classes from "./ResultPanel.module.css";

interface Props {
  title: string;
  year: number;
  /** null: the place has no result in this election */
  result: RegionResult | null;
  previous?: PreviousRegionResult;
  /** e.g. "1998" */
  previousLabel?: string;
  previousYear?: number;
  /** the previous result is an approximation */
  estimated?: boolean;
  /** national result, drawn as a marker on each bar; omit when the panel itself shows the national result */
  national?: RegionResult | null;
  partiesById: Map<PartyId, Party>;
  /** shown in place of the back link while nothing is selected */
  hint: string;
  onBack?: () => void;
  emptyText: string;
  notes: ReactNode;
}

/** Bars share one fixed scale, so their lengths can be compared between places and years. */
const BAR_MAX = 0.85;
const barWidth = (share: number) => `${Math.min(share / BAR_MAX, 1) * 100}%`;

export default function ResultPanel({
  title,
  year,
  result,
  previous,
  previousLabel,
  previousYear,
  estimated = false,
  national,
  partiesById,
  hint,
  onBack,
  emptyText,
  notes,
}: Props) {
  const nationalShares = national ? sharesOf(national) : null;
  const isNeutral = (id: PartyId) => partiesById.get(id)?.colorKind === "neutral";
  const rows = result
    ? Object.entries(sharesOf(result)).sort(
        ([a, x], [b, y]) => Number(isNeutral(a)) - Number(isNeutral(b)) || y - x,
      )
    : [];

  return (
    <div className={classes.panel}>
      <div className={classes.top}>
        {onBack ? (
          <button type="button" className={classes.back} onClick={onBack}>
            <IconArrowLeft size={14} aria-hidden /> Germany
          </button>
        ) : (
          <span className={classes.hint}>{hint}</span>
        )}
      </div>

      <h2 className={classes.title}>{title}</h2>
      <div className={classes.meta}>
        <p>
          Bundestag {year}
          {result && ` · Turnout ${((result.voters / result.eligible) * 100).toFixed(1)}%`}
        </p>
        {estimated && previous && <span className={classes.estimated}>{previousLabel} comparison estimated</span>}
      </div>

      {!result && <p className={classes.empty}>{emptyText}</p>}

      {result && (
        <table className={classes.table}>
          <thead>
            <tr>
              <th scope="col">Party</th>
              <th scope="col" className={classes.barHead}>
                {nationalShares && (
                  <span className={classes.markerKey}>
                    <span className={classes.markerSample} aria-hidden /> Germany overall
                  </span>
                )}
              </th>
              <th scope="col">Share</th>
              <th scope="col">
                {previous && previousLabel && `vs. ${previousLabel}`}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([id, share]) => {
              const party = partiesById.get(id);
              const delta = changeInPoints(result, previous, id, partiesById, previousYear);
              const overall = nationalShares?.[id];
              return (
                <tr key={id}>
                  <th scope="row">{party ? <PartyName party={party} year={year} /> : id}</th>
                  <td className={classes.barCell}>
                    <div className={classes.barTrack}>
                      <div className={classes.bar} style={{ width: barWidth(share), background: party?.color }} />
                      {overall !== undefined && (
                        <span
                          className={classes.marker}
                          style={{ left: barWidth(overall) }}
                          role="img"
                          aria-label={`Germany overall: ${(overall * 100).toFixed(1)}%`}
                          title={`Germany overall: ${(overall * 100).toFixed(1)}%`}
                        />
                      )}
                    </div>
                  </td>
                  <td className={classes.share}>{(share * 100).toFixed(1)}%</td>
                  <td className={delta !== null && delta >= 0 ? classes.gain : classes.loss}>
                    {delta === null ? "" : formatChange(delta)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <Popover.Root>
        <Popover.Trigger className={classes.info}>
          <IconInfoCircle size={16} aria-hidden /> About this data
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="top" align="start" sideOffset={8} className={classes.positioner}>
            <Popover.Popup className={classes.popup}>{notes}</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
