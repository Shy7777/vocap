export const SKINS = [
  { id: 'default', label: '默认' },
  { id: 'light', label: '浅色' },
  { id: 'dingtalk', label: '钉钉' }
] as const

export type Skin = (typeof SKINS)[number]['id']

export function isLightSkin(skin: Skin): boolean {
  return skin === 'light' || skin === 'dingtalk'
}

export function resolveSkin(value: unknown): Skin {
  return SKINS.find(({ id }) => id === value)?.id ?? 'default'
}
