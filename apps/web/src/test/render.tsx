// Test helper: mounts a component under the real Tamagui provider so the
// component tests exercise the same config the app ships.

import { tamaguiConfig } from "@rando/ui/tamagui.config";
import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement } from "react";
import { TamaguiProvider } from "tamagui";

export function renderWithTamagui(ui: ReactElement): RenderResult {
	return render(
		<TamaguiProvider config={tamaguiConfig} defaultTheme="light">
			{ui}
		</TamaguiProvider>
	);
}
