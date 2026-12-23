"use client";

import { IconInfoCircle } from "@tabler/icons-react";
import { useState, type CSSProperties } from "react";
import type { HistoryNote } from "../election-map/lib/history";
import classes from "./MapNote.module.css";

interface Props {
  note: HistoryNote;
  /** position of the icon as a share (0-1) of the map */
  x: number;
  y: number;
}

/** Coloured tile on the map. Opens in place: the icon stays under the pointer, the text unfolds next to it. */
export default function MapNote({ note, x, y }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className={classes.note}
      data-open={open || undefined}
      style={{ "--x": `${x * 100}%`, "--y": `${y * 100}%` } as CSSProperties}
      onClick={(e) => e.stopPropagation()} // a click on the map would change the selection
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        className={classes.toggle}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`About ${note.title}`}
        title={open ? "Close" : `About ${note.title}`}
      >
        <IconInfoCircle size={18} aria-hidden />
      </button>
      {open && (
        <div className={classes.text}>
          <h3>{note.title}</h3>
          <p>{note.text}</p>
        </div>
      )}
    </div>
  );
}
