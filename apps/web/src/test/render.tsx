// Test helper: mounts a component under the real Tamagui provider so the
// component tests exercise the same config the app ships.

import type { ReactElement } from 'react'
import { render, type RenderResult } from '@testing-library/react'
import { TamaguiProvider } from 'tamagui'
import { tamaguiConfig } from '@rando/ui/tamagui.config'

export function renderWithTamagui(ui: ReactElement): RenderResult {
  return render(
    <TamaguiProvider config={tamaguiConfig} defaultTheme="light">
      {ui}
    </TamaguiProvider>,
  )
}
