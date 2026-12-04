"use client";

import { Slider } from "@base-ui/react/slider";
import { IconPlayerPauseFilled, IconPlayerPlayFilled } from "@tabler/icons-react";
import { motion, useReducedMotion } from "motion/react";
import type { Election } from "../election-map/types";
import classes from "./slider.module.css";

interface Props {
    elections: Election[];
    index: number;
    onChange: (index: number) => void;
    playing: boolean;
    onTogglePlay: () => void;
}

/** The slider value is an index into `elections`, so it can only stop on election years. */
export default function ElectionSlider({ elections, index, onChange, playing, onTogglePlay }: Props) {
    const last = elections.length - 1;
    const year = elections[index]?.year;
    const reduceMotion = useReducedMotion();

    // Ticks and labels are positioned as a share of the whole election range.
    const percent = (i: number) => (last > 0 ? (i / last) * 100 : 0);

    return (
        <div className={classes.row}>
            <button
                type="button"
                className={classes.play}
                onClick={onTogglePlay}
                aria-label={playing ? "Pause" : "Play"}
                title={playing ? "Pause" : "Play"}
            >
                {playing ? <IconPlayerPauseFilled size={16} /> : <IconPlayerPlayFilled size={16} />}
            </button>

            <div className={classes.rail}>
                <Slider.Root
                    className={classes.root}
                    value={index}
                    onValueChange={(value) => {
                        if (typeof value === "number") onChange(value);
                    }}
                    min={0}
                    max={last}
                    step={1}
                    largeStep={5}
                >

                    <div className={classes.railInner}>
                        <div className={classes.yearTrack} aria-hidden>
                            <motion.span
                                key={year}
                                className={classes.year}
                                style={{ left: `${percent(index)}%` }}
                                initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: reduceMotion ? 0 : 0.14 }}
                            >
                                {year}
                            </motion.span>
                        </div>

                        <Slider.Control className={classes.control}>
                            <Slider.Track className={classes.track}>
                                <Slider.Indicator className={classes.indicator} />
                                {elections.map((election, i) => (
                                    <span
                                        key={election.id}
                                        aria-hidden
                                        className={classes.tick}
                                        data-passed={i <= index || undefined}
                                        style={{ left: `${percent(i)}%` }}
                                    />
                                ))}
                                <Slider.Thumb
                                    className={classes.thumb}
                                    aria-valuetext={year === undefined ? undefined : String(year)}
                                />
                            </Slider.Track>
                        </Slider.Control>

                        <div className={classes.labels} aria-hidden>
                            {elections.map((election, i) => (
                                <span
                                    key={election.id}
                                    className={classes.label}
                                    data-active={i === index || undefined}
                                    data-edge={i === 0 ? "start" : i === last ? "end" : undefined}
                                    style={{ left: `${percent(i)}%` }}
                                >
                                    {election.year}
                                </span>
                            ))}
                        </div>
                    </div>
                </Slider.Root>
            </div>
        </div>
    );
}
