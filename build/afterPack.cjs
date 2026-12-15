/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs')
const path = require('node:path')

const KEEP_PAKS = new Set(['en-US.pak', 'en-GB.pak', 'zh-CN.pak', 'zh-TW.pak'])
const KEEP_LPROJS = new Set(['en.lproj', 'en_GB.lproj', 'zh_CN.lproj', 'zh_TW.lproj'])

/**
 * Strip unused Chromium locale packs on Windows/Linux (and inside macOS Electron Framework
 * before ad-hoc signing / packaging) to save ~45 MB uncompressed (~15-20 MB compressed).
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
    const fwResDir = path.join(
      appOutDir,
      appName,
      'Contents',
      'Frameworks',
      'Electron Framework.framework',
      'Versions',
      'A',
      'Resources'
    )
    if (!fs.existsSync(fwResDir)) return
    let removed = 0
    for (const entry of fs.readdirSync(fwResDir)) {
      if (entry.endsWith('.lproj') && !KEEP_LPROJS.has(entry)) {
        fs.rmSync(path.join(fwResDir, entry), { recursive: true, force: true })
        removed++
      }
    }
    console.log(`[afterPack] stripped ${removed} unused macOS framework .lproj bundles`)
  }
}
