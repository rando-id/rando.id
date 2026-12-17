"use client";

import { tamaguiConfig } from "@rando/ui/tamagui.config";
import type { ReactNode } from "react";
import { TamaguiProvider } from "tamagui";

export function TamaguiProviderClient({ children }: { children: ReactNode }) {
	return (
		<TamaguiProvider config={tamaguiConfig} defaultTheme="light">
			{children}
		</TamaguiProvider>
	);
}
