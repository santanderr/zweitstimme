"use client";

import { Button, Group, Slider, Text } from "@mantine/core";
import type { Election } from "../election-map/types";

interface Props {
    elections: Election[];
    index: number;
    onChange: (index: number) => void;
    playing: boolean;
    onTogglePlay: () => void;
}

// Only these ticks get a printed year; every election still gets a tick mark.
const LABELLED_YEARS = new Set([1949, 1972, 1990, 2005, 2025]);

/** The slider value is an index into `elections`, so it can only stop on election years. */
export default function ElectionSlider({ elections, index, onChange, playing, onTogglePlay }: Props) {
    const last = elections.length - 1;
    const marks = elections.map((e, i) => ({
        value: i,
        label: LABELLED_YEARS.has(e.year) ? String(e.year) : undefined,
    }));

    return (
        <Group align="flex-start" wrap="nowrap" gap="md">
            <Button onClick={onTogglePlay} variant="dark" miw={92}>
                {playing ? "Pause" : "Play"}
            </Button>
            <Slider
                style={{ flex: 1}}
                min={0}
                max={last}
                step={1}
                value={index}
                onChange={onChange}
                marks={marks}
                label={(v) => elections[v]?.year ?? ""}
                thumbLabel="Election year"
                mb="xl"
            />
            <Text fw={600} fz="var(--type-2xl)" lh={1.1} miw={70} ta="right">
                {elections[index]?.year}
            </Text>
        </Group>
    );
}