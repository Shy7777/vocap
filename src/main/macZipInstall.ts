// macOS self-replace installer for unsigned/ad-hoc signed ZIP updates.
// Bypasses Squirrel.Mac code-signature validation by extracting via ditto,
// stripping quarantine xattrs, atomically swapping the .app bundle with rollback,
// and relaunching after the old process exits to avoid single-instance lock races.
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { app } from 'electron'

const execFileAsync = promisify(execFile)

const RELAUNCH_WAIT_MAX_ATTEMPTS = 150
const RELAUNCH_WAIT_INTERVAL_SECONDS = '0.1'

function buildMacRelaunchScript(): string {
  return [
    'app_path="$1"',
    'old_pid="$2"',
    'i=0',
    `while [ "$i" -lt ${RELAUNCH_WAIT_MAX_ATTEMPTS} ] && kill -0 "$old_pid" 2>/dev/null; do`,
    `  sleep ${RELAUNCH_WAIT_INTERVAL_SECONDS}`,
    '  i=$((i + 1))',
    'done',
    'open -n "$app_path"'
  ].join('\n')
}

function scheduleMacRelaunch(destApp: string, pid: number = process.pid): void {
  const script = buildMacRelaunchScript()
  const child = spawn('/bin/sh', ['-c', script, 'vocap-relaunch', destApp, String(pid)], {
    detached: true,
    stdio: 'ignore'
  })
  child.unref()
}

function currentAppBundlePath(): string {
  const bundle = path.resolve(process.execPath, '../../..')
  if (!bundle.endsWith('.app')) {
    throw new Error(`无法定位当前应用包：${bundle}`)
  }
  return bundle
}

function findAppBundle(dir: string): string | null {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name.endsWith('.app')) {
      return path.join(dir, entry.name)
    }
  }
  return null
}

async function movePath(src: string, dest: string): Promise<void> {
  try {
    await fsp.rename(src, dest)
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code
    if (code !== 'EXDEV') throw err
    await fsp.cp(src, dest, { recursive: true, verbatimSymlinks: true })
    await fsp.rm(src, { recursive: true, force: true })
  }
}

export async function installMacZipAndRelaunch(zipPath: string): Promise<void> {
  if (!fs.existsSync(zipPath)) {
    throw new Error(`更新包不存在：${zipPath}`)
  }

  const currentApp = currentAppBundlePath()
  const destName = path.basename(currentApp)
  const destDir = path.dirname(currentApp)
  const destApp = path.join(destDir, destName)
  const staging = path.join(app.getPath('temp'), `vocap-update-${Date.now()}`)
  const backup = `${currentApp}.old`

  await fsp.rm(staging, { recursive: true, force: true })
  await fsp.mkdir(staging, { recursive: true })

  try {
    await execFileAsync('ditto', ['-xk', zipPath, staging])
    const unpacked = findAppBundle(staging)
    if (!unpacked) {
      throw new Error('更新包内未找到 .app 应用包')
    }

    // Clear quarantine flag on extracted bundle so Gatekeeper allows clean relaunch
    await execFileAsync('xattr', ['-cr', unpacked]).catch(() => undefined)

    const source = path.join(staging, destName)
    if (path.basename(unpacked) !== destName) {
      await movePath(unpacked, source)
    }
    const from = fs.existsSync(source) ? source : unpacked

    await fsp.rm(backup, { recursive: true, force: true }).catch(() => undefined)
    await movePath(currentApp, backup)
    try {
      await movePath(from, destApp)
    } catch (swapErr) {
      await movePath(backup, currentApp).catch(() => undefined)
      throw swapErr
    }

    await fsp.rm(backup, { recursive: true, force: true }).catch(() => undefined)
    await fsp.rm(staging, { recursive: true, force: true }).catch(() => undefined)
    scheduleMacRelaunch(destApp, process.pid)
    app.quit()
  } finally {
    await fsp.rm(staging, { recursive: true, force: true }).catch(() => undefined)
  }
}
