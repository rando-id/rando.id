import { describe, expect, it } from 'vitest'
import defaultExport, { config, tamaguiConfig } from '../tamagui.config'
import * as barrel from '../index'

describe('tamagui config', () => {
  it('builds a config with themes and tokens from the v4 defaults', () => {
    expect(Object.keys(tamaguiConfig.themes)).toEqual(expect.arrayContaining(['light', 'dark']))
    expect(Object.keys(tamaguiConfig.tokens)).toEqual(
      expect.arrayContaining(['space', 'size', 'radius']),
    )
  })

  it('exposes the same instance under the names the Tamagui compiler looks for', () => {
    expect(config).toBe(tamaguiConfig)
    expect(defaultExport).toBe(tamaguiConfig)
  })

  it('re-exports the config from the package entry', () => {
    expect(barrel.tamaguiConfig).toBe(tamaguiConfig)
  })
})
