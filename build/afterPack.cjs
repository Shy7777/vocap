/* eslint-disable @typescript-eslint/no-require-imports */
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const KEEP_PAKS = new Set(['en-US.pak', 'en-GB.pak', 'zh-CN.pak', 'zh-TW.pak'])
const KEEP_LPROJS = new Set(['en.lproj', 'en_GB.lproj', 'zh_CN.lproj', 'zh_TW.lproj'])

/**
 * 1. Strip unused Chromium locale packs on Windows/Linux and inside macOS Electron Framework
 *    to save ~45 MB uncompressed (~15-20 MB compressed).
 * 2. On macOS unsigned builds (no Developer ID certificate), apply a valid ad-hoc signature
 *    (`codesign --force --deep --sign -`) after stripping resources so Gatekeeper does not
 *    falsely report "Vocap.app is damaged" ("code has no resources") on Apple Silicon.
 */
exports.default = async function afterPack(context) {
  const { appOutDir, electronPlatformName } = context

  if (electronPlatformName === 'win32' || electronPlatformName === 'linux') {
    const localesDir = path.join(appOutDir, 'locales')
    if (!fs.existsSync(localesDir)) return
    let removed = 0
    for (const entry of fs.readdirSync(localesDir)) {
      if (entry.endsWith('.pak') && !KEEP_PAKS.has(entry)) {
        fs.rmSync(path.join(localesDir, entry), { force: true })
        removed++
      }
    }
    console.log(`[afterPack] stripped ${removed} unused locale .pak files`)
    return
  }

  if (electronPlatformName === 'darwin') {
    const appName = `${context.packager.appInfo.productFilename}.app`
    const appPath = path.join(appOutDir, appName)
    const fwResDir = path.join(
      appPath,
      'Contents',
      'Frameworks',
      'Electron Framework.framework',
      'Versions',
      'A',
      'Resources'
    )
    if (fs.existsSync(fwResDir)) {
      let removed = 0
      for (const entry of fs.readdirSync(fwResDir)) {
        if (entry.endsWith('.lproj') && !KEEP_LPROJS.has(entry)) {
          fs.rmSync(path.join(fwResDir, entry), { recursive: true, force: true })
          removed++
        }
      }
      console.log(`[afterPack] stripped ${removed} unused macOS framework .lproj bundles`)
    }

    // Re-sign ad-hoc on macOS when no commercial Developer ID signing identity is configured.
    // Without _CodeSignature/CodeResources, Apple Silicon macOS flags downloaded apps as "damaged".
    const hasCommercialCert = Boolean(process.env.CSC_LINK || process.env.CSC_NAME)
    if (process.platform === 'darwin' && !hasCommercialCert && fs.existsSync(appPath)) {
      try {
        execFileSync('xattr', ['-cr', appPath], { stdio: 'inherit' })
      } catch {
        // Ignore if xattr has nothing to clear
      }
      execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' })
      console.log(`[afterPack] applied ad-hoc codesign to ${appName}`)
    }
  }
}
