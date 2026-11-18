"use client";

import { useEffect, useMemo, useState } from "react";
import {
    Alert,
    Container,
    Grid,
    Group,
    Loader,
    Paper,
    SegmentedControl,
    Select,
    Stack,
    Text,
    Title,
} from "@mantine/core";
import ElectionMap from "./ElectionMap";
import ElectionSlider from "./slider";
import { loadAll, type LoadedData } from "../election-map/lib/data";
import { regionFeatures, regionIdsOf } from "../election-map/lib/geo";
import { sharesOf } from "../election-map/lib/colors";
import { IS_DEMO_DATA, makeDummyResults } from "../election-map/lib/dummyResults";
import type { MapMetric, RegionId } from "../election-map/types";

const STEP_MS = 1500;

/** Holds all view state (election index, metric, selection). page.tsx stays a thin shell. */
export default function ElectionExplorer() {
    const [data, setData] = useState<LoadedData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [index, setIndex] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [metricKind, setMetricKind] = useState<"winner" | "share">("winner");
    const [sharePartyId, setSharePartyId] = useState("union");
    const [selected, setSelected] = useState<RegionId | null>(null);

    useEffect(() => {
        loadAll()
            .then(setData)
            .catch((e) => setError(String(e)));
    }, []);

    const last = (data?.elections.length ?? 1) - 1;

    // play: advance one election at a time, stop at the last one
    useEffect(() => {
        if (!playing) return;
        if (index >= last) {
            setPlaying(false);
            return;
        }
        const t = setTimeout(() => setIndex((i) => Math.min(i + 1, last)), STEP_MS);
        return () => clearTimeout(t);
    }, [playing, index, last]);

    const election = data?.elections[index];
    const boundaries = data && election ? data.boundarySets[election.boundarySetId] : null;

    const results = useMemo(
        () =>
            data && election && boundaries
                ? makeDummyResults(election, data.parties, regionIdsOf(boundaries))
                : null,
        [data, election, boundaries],
    );

    const metric: MapMetric = useMemo(
        () => (metricKind === "winner" ? { kind: "winner" } : { kind: "share", partyId: sharePartyId }),
        [metricKind, sharePartyId],
    );

    const partyOptions = useMemo(() => {
        if (!data) return [];
        const members = new Set(data.parties.flatMap((p) => p.aggregateOf ?? []));
        return data.parties
            .filter((p) => !members.has(p.id) && p.colorKind !== "neutral")
            .map((p) => ({ value: p.id, label: p.abbreviation }));
    }, [data]);

    if (error) {
        return (
            <Container py="md">
                <Alert color="red" title="Could not load data">
                    {error}
                </Alert>
            </Container>
        );
    }
    if (!data || !election || !boundaries) {
        return (
            <Container py="xl">
                <Loader />
            </Container>
        );
    }

    const partiesById = new Map(data.parties.map((p) => [p.id, p]));
    const selectedFeature = regionFeatures(boundaries).features.find(
        (f: { properties: { regionId: string | null; }; }) => f.properties.regionId === selected,
    );
    const selectedResult = results?.results.find((r) => r.regionId === selected);

    function togglePlay() {
        if (!playing && index >= last) setIndex(0); // restart from the beginning
        setPlaying((p) => !p);
    }

    return (
        <Container size="xl" py="md">
            <Stack gap="md">
                <Title order={2}>Bundestag elections, 1949 to 2025</Title>

                {IS_DEMO_DATA && (
                    <Alert color="yellow" title="Demo data">
                        The colors and numbers shown are randomly generated test data, not real results.
                    </Alert>
                )}

                <Group>
                    <SegmentedControl
                        value={metricKind}
                        onChange={(v) => setMetricKind(v as "winner" | "share")}
                        data={[
                            { value: "winner", label: "Winner" },
                            { value: "share", label: "Vote share" },
                        ]}
                    />
                    {metricKind === "share" && (
                        <Select
                            aria-label="Party"
                            data={partyOptions}
                            value={sharePartyId}
                            onChange={(v) => v && setSharePartyId(v)}
                            allowDeselect={false}
                            w={140}
                        />
                    )}
                </Group>

                <Grid>
                    <Grid.Col span={{ base: 12, md: 8 }}>
                        <ElectionMap
                            background={data.boundarySets["germany-1990"]}
                            boundaries={boundaries}
                            results={results}
                            parties={data.parties}
                            metric={metric}
                            selectedRegionId={selected}
                            onSelect={setSelected}
                        />
                    </Grid.Col>

                    <Grid.Col span={{ base: 12, md: 4 }}>
                        <Paper withBorder p="md">
                            {!selected && <Text c="dimmed">Click a state to see its results.</Text>}
                            {selected && (
                                <Stack gap="xs">
                                    <Title order={4}>{selectedFeature?.properties.name ?? selected}</Title>
                                    <Text c="dimmed" size="sm">
                                        Bundestag {election.year}
                                    </Text>
                                    {!selectedResult && (
                                        <Text>No data for this region in this election.</Text>
                                    )}
                                    {selectedResult && (
                                        <>
                                            <Text size="sm">
                                                Turnout: {((selectedResult.voters / selectedResult.eligible) * 100).toFixed(1)}%
                                            </Text>
                                            {Object.entries(sharesOf(selectedResult))
                                                .sort((a, b) => b[1] - a[1])
                                                .map(([id, share]) => (
                                                    <Group key={id} justify="space-between">
                                                        <Text size="sm">{partiesById.get(id)?.abbreviation ?? id}</Text>
                                                        <Text size="sm">{(share * 100).toFixed(1)}%</Text>
                                                    </Group>
                                                ))}
                                        </>
                                    )}
                                </Stack>
                            )}
                        </Paper>
                    </Grid.Col>
                </Grid>

                <ElectionSlider
                    elections={data.elections}
                    index={index}
                    onChange={setIndex}
                    playing={playing}
                    onTogglePlay={togglePlay}
                />
            </Stack>
        </Container>
    );
}