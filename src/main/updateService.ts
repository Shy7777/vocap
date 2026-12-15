// Silent GitHub Releases update checker (non-intrusive, 12h TTL cache, zero popups).
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { UpdateCheckInfo } from '@shared/types'

const RELEASES_API = 'https://api.github.com/repos/huangjunsen0406/vocap/releases/latest'
const RELEASES_WEB = 'https://github.com/huangjunsen0406/vocap/releases/latest'
const CACHE_TTL_MS = 12 * 60 * 60 * 1000

let memCache: UpdateCheckInfo | null = null

function cacheFilePath(): string {
  return path.join(app.getPath('userData'), 'update-check.json')
}

function parseVersionParts(v: string): [number, number, number] {
  const clean = String(v || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]
  const parts = clean.split('.').map((p) => Number.parseInt(p, 10) || 0)
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0]
}

export function isNewerVersion(latest: string, current: string): boolean {
  const a = parseVersionParts(latest)
  const b = parseVersionParts(current)
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true
    if (a[i] < b[i]) return false
  }
  return false
}

function readDiskCache(currentVersion: string): UpdateCheckInfo | null {
  try {
    const p = cacheFilePath()
    if (!fs.existsSync(p)) return null
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as UpdateCheckInfo
    if (!parsed || typeof parsed.latestVersion !== 'string') return null
    return {
      ...parsed,
      currentVersion,
      hasUpdate: isNewerVersion(parsed.latestVersion, currentVersion)
    }
  } catch {
    return null
  }
}

function writeDiskCache(info: UpdateCheckInfo): void {
  try {
    const p = cacheFilePath()
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(p, `${JSON.stringify(info, null, 2)}\n`, 'utf8')
  } catch {
    // ignore cache write failure
  }
}

export async function checkGitHubUpdate(force = false): Promise<UpdateCheckInfo | null> {
  const currentVersion = app.getVersion()

  if (!force) {
    if (memCache && Date.now() - memCache.checkedAt < CACHE_TTL_MS) {
      return {
        ...memCache,
        currentVersion,
        hasUpdate: isNewerVersion(memCache.latestVersion, currentVersion)
      }
    }
    const disk = readDiskCache(currentVersion)
    if (disk && Date.now() - disk.checkedAt < CACHE_TTL_MS) {
      memCache = disk
      return disk
    }
  }

  try {
    const res = await fetch(RELEASES_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `Vocap/${currentVersion}`
      },
      signal: AbortSignal.timeout(8_000)
    })
    if (!res.ok) {
      return memCache || readDiskCache(currentVersion)
    }
    const json = (await res.json()) as { tag_name?: string; html_url?: string }
    const tag = String(json.tag_name || '')
      .trim()
      .replace(/^v/i, '')
    if (!tag) {
      return memCache || readDiskCache(currentVersion)
    }
    const info: UpdateCheckInfo = {
      currentVersion,
      latestVersion: tag,
      hasUpdate: isNewerVersion(tag, currentVersion),
      releaseUrl:
        typeof json.html_url === 'string' && json.html_url.startsWith('https://')
          ? json.html_url
          : RELEASES_WEB,
      checkedAt: Date.now()
    }
    memCache = info
    writeDiskCache(info)
    return info
  } catch {
    return memCache || readDiskCache(currentVersion)
  }
}
