// Native A4 printable dictation worksheet PDF generator using Electron's built-in Chromium PDF engine (zero external deps).
import { BrowserWindow } from 'electron'
import fs from 'node:fs'

export interface DictationPdfWord {
  w: string
  us?: string
  uk?: string
  meaning: string
}

export interface DictationPdfPayload {
  title: string
  subtitle?: string
  words: DictationPdfWord[]
  includeAnswers?: boolean
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatToday(): string {
  const d = new Date()
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function buildDictationWorksheetHtml(payload: DictationPdfPayload): string {
  const words = payload.words.slice(0, 600)
  const title = escapeHtml(payload.title || 'Vocap 单词默写纸')
  const subtitle = escapeHtml(payload.subtitle || `共 ${words.length} 词 · ${formatToday()}`)

  const promptRows = words
    .map((item, idx) => {
      const phonetic = item.us || item.uk || ''
      const meaning = escapeHtml(item.meaning || '（暂无中文释义）')
      return `
        <div class="row">
          <div class="row-top">
            <span class="idx">${idx + 1}.</span>
            <span class="meaning">${meaning}</span>
            ${phonetic ? `<span class="ph">/${escapeHtml(phonetic.replace(/^\/+|\/+$/g, ''))}/</span>` : ''}
          </div>
          <div class="write-line"></div>
        </div>
      `
    })
    .join('')

  const answerRows = words
    .map((item, idx) => {
      const phonetic = item.us || item.uk || ''
      return `
        <tr>
          <td class="ans-idx">${idx + 1}</td>
          <td class="ans-word">${escapeHtml(item.w)}</td>
          <td class="ans-ph">${phonetic ? `/${escapeHtml(phonetic.replace(/^\/+|\/+$/g, ''))}/` : ''}</td>
          <td class="ans-zh">${escapeHtml(item.meaning || '')}</td>
        </tr>
      `
    })
    .join('')

  const includeAnswers = payload.includeAnswers !== false

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>${title}</title>
<style>
  @page { size: A4; margin: 14mm 13mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 0;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif;
    color: #18181b;
    background: #ffffff;
    font-size: 11px;
    line-height: 1.45;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    padding-bottom: 10px;
    margin-bottom: 14px;
    border-bottom: 1.5px solid #18181b;
  }
  .brand {
    font-size: 9px;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #d97706;
    margin-bottom: 3px;
  }
  h1 {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
    color: #09090b;
  }
  .sub {
    margin-top: 3px;
    font-size: 10.5px;
    color: #52525b;
  }
  .score-box {
    text-align: right;
    font-size: 10.5px;
    color: #3f3f46;
  }
  .score-line {
    display: inline-block;
    width: 52px;
    border-bottom: 1px solid #52525b;
    margin: 0 3px;
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    column-gap: 20px;
    row-gap: 11px;
  }
  .row {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .row-top {
    display: flex;
    align-items: baseline;
    gap: 5px;
    min-height: 16px;
  }
  .idx {
    font-weight: 700;
    color: #71717a;
    min-width: 22px;
    font-variant-numeric: tabular-nums;
  }
  .meaning {
    color: #18181b;
    font-size: 11px;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ph {
    font-size: 9.5px;
    color: #a1a1aa;
    white-space: nowrap;
  }
  .write-line {
    height: 22px;
    margin-left: 26px;
    border-bottom: 1px solid #a1a1aa;
  }
  .answer-page {
    page-break-before: always;
    break-before: page;
  }
  .ans-title {
    font-size: 14px;
    font-weight: 700;
    margin: 0 0 10px 0;
    padding-bottom: 6px;
    border-bottom: 1px solid #d4d4d8;
    color: #09090b;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.5px;
  }
  tr {
    break-inside: avoid;
    page-break-inside: avoid;
    border-bottom: 0.5px solid #e4e4e7;
  }
  td {
    padding: 4px 6px;
    vertical-align: baseline;
  }
  .ans-idx {
    width: 32px;
    color: #71717a;
    font-variant-numeric: tabular-nums;
  }
  .ans-word {
    width: 155px;
    font-weight: 700;
    color: #09090b;
  }
  .ans-ph {
    width: 110px;
    color: #71717a;
    font-size: 9.5px;
  }
  .ans-zh {
    color: #3f3f46;
  }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">VOCAP · DICTATION WORKSHEET</div>
      <h1>${title}</h1>
      <div class="sub">${subtitle}</div>
    </div>
    <div class="score-box">
      <div>姓名：<span class="score-line"></span></div>
      <div style="margin-top: 5px;">得分：<span class="score-line"></span> / ${words.length}</div>
    </div>
  </div>
  <div class="grid">${promptRows}</div>
  ${
    includeAnswers
      ? `<div class="answer-page">
    <h2 class="ans-title">参考答案（Answer Key）· ${title}</h2>
    <table><tbody>${answerRows}</tbody></table>
  </div>`
      : ''
  }
</body>
</html>`
}

export async function exportWorksheetPdf(
  payload: DictationPdfPayload,
  targetPath: string
): Promise<void> {
  if (!payload.words?.length) {
    throw new Error('当前列表中没有可导出的单词')
  }
  const html = buildDictationWorksheetHtml(payload)
  const pdfWin = new BrowserWindow({
    show: false,
    width: 794,
    height: 1123,
    webPreferences: {
      javascript: false,
      sandbox: true
    }
  })
  try {
    const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
    await pdfWin.loadURL(dataUrl)
    const pdfBuf = await pdfWin.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { top: 0.35, bottom: 0.35, left: 0.35, right: 0.35 }
    })
    await fs.promises.writeFile(targetPath, pdfBuf)
  } finally {
    if (!pdfWin.isDestroyed()) {
      pdfWin.destroy()
    }
  }
}
