"use client";

import {
	canSave,
	inSeasonPacks,
	isSeedSelection,
	resolvePack,
	slotsUsed,
	THEME_PACKS,
	type ThemeMode,
} from "@rando/config/themes";
import { useState } from "react";
import { Button, Text, XStack, YStack } from "tamagui";

import { useThemePrefs } from "./ThemeProvider";

const MODES: readonly { value: ThemeMode; label: string }[] = [
	{ value: "light", label: "Light" },
	{ value: "dark", label: "Dark" },
	{ value: "system", label: "System" },
];

function Swatch({ selection }: { selection: string }) {
	const { light } = resolvePack(selection);
	return (
		<XStack aria-hidden rounded="$10" overflow="hidden" borderWidth={1} borderColor="$borderColor">
			{[light.background, light.primary, light.accent].map((color) => (
				<YStack key={color} width={12} height={20} style={{ backgroundColor: color }} />
			))}
		</XStack>
	);
}

export function ThemePicker({ now = new Date() }: { now?: Date }) {
	const { prefs, limit, setMode, select, shuffle, toggleSave } = useThemePrefs();
	const [open, setOpen] = useState(false);

	const inSeason = inSeasonPacks(now);
	const savedOnly = prefs.saved.filter((s) => !inSeason.some((p) => p.id === s) && s !== "default");
	const unsavedShuffle = isSeedSelection(prefs.selection) && !prefs.saved.includes(prefs.selection);
	const shown = new Set(["default", ...inSeason.map((p) => p.id), ...savedOnly]);
	const more = THEME_PACKS.filter((pack) => !shown.has(pack.id));
	const used = slotsUsed(prefs, now);
	const isSaved = prefs.saved.includes(prefs.selection);
	const row = (selection: string, label: string, note?: string) => (
		<Button
			key={selection}
			size="$3"
			chromeless={prefs.selection !== selection}
			justify="flex-start"
			aria-pressed={prefs.selection === selection}
			onPress={() => select(selection)}
			icon={<Swatch selection={selection} />}
		>
			{label}
			{note ? ` · ${note}` : ""}
		</Button>
	);

	return (
		<YStack position="relative">
			<Button size="$3" aria-expanded={open} aria-haspopup="dialog" onPress={() => setOpen((o) => !o)}>
				Theme
			</Button>
			{open && (
				<YStack
					role="dialog"
					aria-label="Choose a theme"
					position="absolute"
					style={{
						top: "100%",
						right: 0,
						marginTop: 8,
						zIndex: 50,
						width: 280,
						// The list is long (every pack is listed): keep the panel on screen and scroll inside it.
						maxHeight: "min(80vh, 640px)",
						overflowY: "auto",
					}}
					bg="$background"
					borderWidth={1}
					borderColor="$borderColor"
					rounded="$4"
					p="$3"
					gap="$3"
				>
					<XStack gap="$1">
						{MODES.map(({ value, label }) => (
							<Button
								key={value}
								size="$2"
								flex={1}
								chromeless={prefs.mode !== value}
								aria-pressed={prefs.mode === value}
								onPress={() => setMode(value)}
							>
								{label}
							</Button>
						))}
					</XStack>

					<YStack gap="$1">
						{row("default", "Rando")}
						{inSeason.map((pack) => row(pack.id, pack.name, "in season"))}
						{unsavedShuffle && row(prefs.selection, "Shuffled", "not saved")}
						{savedOnly.map((s) =>
							row(
								s,
								isSeedSelection(s) ? "Shuffled" : (THEME_PACKS.find((p) => p.id === s)?.name ?? s),
								"saved"
							)
						)}
					</YStack>

					{more.length > 0 && (
						<YStack gap="$1">
							<Text fontSize="$2" color="$colorPress">
								More themes
							</Text>
							{more.map((pack) => row(pack.id, pack.name))}
						</YStack>
					)}

					<YStack gap="$2" borderTopWidth={1} borderTopColor="$borderColor" pt="$3">
						<XStack gap="$2">
							<Button size="$3" flex={1} onPress={shuffle}>
								Shuffle
							</Button>
							<Button
								size="$3"
								flex={1}
								disabled={!isSaved && !canSave(prefs, now, limit)}
								onPress={() => toggleSave(prefs.selection)}
							>
								{isSaved ? "Unsave" : "Save"}
							</Button>
						</XStack>
						<Text fontSize="$2" color="$colorPress">
							{used} of {limit} saved themes used
						</Text>
					</YStack>
				</YStack>
			)}
		</YStack>
	);
}
