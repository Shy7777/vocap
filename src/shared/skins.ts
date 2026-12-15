export const SKINS = [
  { id: 'default', label: '默认' },
  { id: 'dingtalk', label: '钉钉' }
] as const

export type Skin = (typeof SKINS)[number]['id']

export function resolveSkin(value: unknown): Skin {
  return SKINS.find(({ id }) => id === value)?.id ?? 'default'
}
