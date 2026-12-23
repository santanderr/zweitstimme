"use client";

import { IconInfoCircle } from "@tabler/icons-react";
import { useState } from "react";
import type { HistoryNote } from "../election-map/lib/history";
import classes from "./MapNote.module.css";

/** Yellow tile on the map. Opens in place: the icon stays under the pointer, the text unfolds next to it. */
export default function MapNote({ notes }: { notes: HistoryNote[] }) {
  const [open, setOpen] = useState(false);
  if (notes.length === 0) return null;

  return (
    <div
      className={classes.anchor}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <div className={classes.note} data-open={open || undefined}>
        <button
          type="button"
          className={classes.toggle}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="About the states in this election"
          title={open ? "Close" : "About the states in this election"}
        >
          <IconInfoCircle size={22} aria-hidden />
        </button>
        {open && (
          <div className={classes.text}>
            {notes.map((n) => (
              <div key={n.regionId}>
                <h3>{n.title}</h3>
                <p>{n.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
