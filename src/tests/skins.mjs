/* eslint-disable @typescript-eslint/explicit-function-return-type -- Node and the renderer both execute this file's plain JavaScript directly. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import electron from 'electron'

// Run in the built renderer through Vocap's existing SNAP_JS smoke-test hook.
async function switchSkin(from, to) {
  async function waitFor(check) {
    for (let i = 0; i < 100; i++) {
      if (await check()) return
      await new Promise((resolve) => setTimeout(resolve, 30))
    }
    throw new Error('Timed out: ' + check)
  }

  const root = document.documentElement
  const find = (selector) => document.querySelector(selector)
  await waitFor(() => find('.lexis-capsule-surface') && root.dataset.skin === from)
  await window.api.setCollapsed(false)
  await waitFor(() => find('[data-act="settings"]'))
  find('[data-act="settings"]').click()
  await waitFor(() => find('[data-settings-tab="window"]'))
  // A long settings tab must not leave the picker above the visible area.
  find('[data-act="settings-tab-tts"]').click()
  await waitFor(() => find('[data-panel="tts-settings"]'))
  const scroll = find('.lexis-settings-tabs > .lexis-scroll')
  scroll.scrollTop = scroll.scrollHeight
  find('[data-settings-tab="window"]').click()
  await waitFor(() => find('input[name="skin"]:checked')?.value === from)
  if (find('.lexis-settings-tabs > .lexis-scroll').scrollTop !== 0) {
    throw new Error('Skin picker scrolled out of view')
  }
  find('input[name="skin"][value="' + to + '"]').click()
  await waitFor(
    () => root.dataset.skin === to && root.classList.contains('dark') === (to === 'default')
  )
  await waitFor(async () => (await window.api.getState()).settings.skin === to)
  return {
    selected: find('input[name="skin"]:checked').value,
    primary: getComputedStyle(root).getPropertyValue('--primary').trim(),
    orientation: find('[role="tablist"][aria-label="设置分类"]').getAttribute('aria-orientation')
  }
}

const profile = mkdtempSync(join(tmpdir(), 'vocap-skins-'))
const settings = join(profile, 'settings.json')

function checkSwitch(from, to) {
  const env = {
    ...process.env,
    SNAP: join(profile, 'window.png'),
    SNAP_EXIT: '1',
    SNAP_DELAY: '300',
    SNAP_JS: `(${switchSkin})(${JSON.stringify(from)}, ${JSON.stringify(to)})`
  }
  delete env.ELECTRON_RUN_AS_NODE
  delete env.ELECTRON_RENDERER_URL
  delete env.EXPAND
  const result = spawnSync(electron, ['.', '--user-data-dir=' + profile], {
    env,
    encoding: 'utf8',
    timeout: 20000,
    windowsHide: true
  })
  if (result.error) throw result.error
  const report = result.stdout.match(/\[snapjs\] (.*)/)?.[1]
  assert.equal(result.status, 0, result.stderr)
  assert.ok(report, result.stdout + result.stderr)
  assert.deepEqual(JSON.parse(report), {
    selected: to,
    primary: to === 'dingtalk' ? '#0089ff' : to === 'light' ? '#d97706' : '#ff9f2e',
    orientation: to === 'dingtalk' ? 'vertical' : 'horizontal'
  })
  const saved = JSON.parse(readFileSync(settings, 'utf8'))
  assert.equal(saved.skin, to)
  assert.equal(saved.cardOpacity, 0.77)
  assert.equal(saved.cloudWriteSync, false)
}

try {
  const legacy = { settingsVersion: 5, cardOpacity: 0.77, cloudWriteSync: false }
  writeFileSync(settings, JSON.stringify(legacy))
  checkSwitch('default', 'light')
  checkSwitch('light', 'dingtalk')
  checkSwitch('dingtalk', 'default')
  writeFileSync(settings, JSON.stringify({ ...legacy, theme: 'light' }))
  checkSwitch('light', 'default')
  writeFileSync(settings, JSON.stringify({ ...legacy, skin: 'unknown' }))
  checkSwitch('default', 'dingtalk')
  console.log('Skin switching, persistence, legacy migration and fallback passed.')
} finally {
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 })
}
