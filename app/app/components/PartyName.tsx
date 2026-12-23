"use client";

import { Popover } from "@base-ui/react/popover";
import type { Party } from "../election-map/types";
import panel from "./ResultPanel.module.css";
import classes from "./PartyName.module.css";

/** The name the party had in the given year. */
function nameIn(party: Party, year: number): string {
  const past = party.historicalNames?.find((n) => n.from <= year && (n.to === undefined || year < n.to));
  return past?.name ?? party.name.de;
}

/** Party label with its background on hover, tap or keyboard. */
export default function PartyName({ party, year }: { party: Party; year: number }) {
  if (party.colorKind === "neutral") return party.abbreviation; // "Sonstige" is not a party

  return (
    <Popover.Root>
      <Popover.Trigger className={classes.trigger} openOnHover delay={250}>
        {party.abbreviation}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className={panel.positioner}>
          <Popover.Popup className={`${panel.popup} ${classes.popup}`}>
            <Popover.Title className={classes.title}>{nameIn(party, year)}</Popover.Title>
            <Popover.Description>{party.history?.en ?? `Founded in ${party.foundingYear}.`}</Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
