import type { AiSection } from '@shared/types'

export interface InlineRun {
  text: string
  bold?: boolean
  code?: boolean
}

export interface WordToken {
  text: string
  isWord: boolean
}

export interface BlockItem {
  kind: 'paragraph' | 'bullet'
  runs: InlineRun[]
}

export interface ParsedAiSection {
  title: string
  rawBody: string
  blocks: BlockItem[]
}

const POS_ABBREV = new Set([
  'n',
  'v',
  'vt',
  'vi',
  'adj',
  'adv',
  'prep',
  'conj',
  'pron',
  'int',
  'art',
  'aux',
  'num',
  'pl',
  'vs',
  'eg',
  'ie'
])

export function stripThinkingTags(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim()
}

export function tokenizeClickableWords(text: string): WordToken[] {
  const tokens: WordToken[] = []
  // Skip IPA (/.../) and URLs, capture English words and affixes (e.g. "Sino-", "-ese")
  const re = /(\/[^/\s]{1,36}\/|https?:\/\/\S+|(?<![A-Za-z])-[A-Za-z]{2,}|[A-Za-z][A-Za-z'-]*)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      tokens.push({ text: text.slice(last, m.index), isWord: false })
    }
    const tok = m[0]
    const nextChar = text[re.lastIndex] || ''
    const low = tok.toLowerCase()
    const isIpaOrUrl = tok.startsWith('/') || /^https?:\/\//i.test(tok)
    const isPosAbbrev = nextChar === '.' && POS_ABBREV.has(low)
    const isClickable = !isIpaOrUrl && !isPosAbbrev && tok.length >= 2 && /[A-Za-z]{2}/.test(tok)
    tokens.push({ text: tok, isWord: isClickable })
    last = re.lastIndex
  }
  if (last < text.length) {
    tokens.push({ text: text.slice(last), isWord: false })
  }
  return tokens
}

export function extractEnglishSentences(rawBody: string): string {
  const lines = rawBody
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .split('\n')
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean)

  const englishLines = lines.filter((line) => {
    const latin = (line.match(/[A-Za-z]/g) || []).length
    const cjk = (line.match(/[\u4e00-\u9fff]/g) || []).length
    const wordCount = (line.match(/[A-Za-z]{2,}/g) || []).length
    return wordCount >= 3 && latin > cjk * 2
  })
  return englishLines.join(' ').trim()
}

export function parseInlineRuns(text: string): InlineRun[] {
  const runs: InlineRun[] = []
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      runs.push({ text: text.slice(last, m.index) })
    }
    const token = m[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      runs.push({ text: token.slice(2, -2), bold: true })
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push({ text: token.slice(1, -1), code: true })
    } else {
      runs.push({ text: token })
    }
    last = re.lastIndex
  }
  if (last < text.length) {
    runs.push({ text: text.slice(last) })
  }
  return runs.length ? runs : [{ text }]
}

export function parseAiRawSections(raw: string): AiSection[] {
  const text = stripThinkingTags(raw).replace(/\r\n/g, '\n').trim()
  if (!text) return []
  const lines = text.split('\n')
  const sections: AiSection[] = []
  let currentTitle = ''
  let currentLines: string[] = []

  const flush = (): void => {
    const body = currentLines.join('\n').trim()
    if (currentTitle || body) {
      sections.push({ title: currentTitle, body })
    }
  }

  for (const line of lines) {
    const m =
      line.match(/^#{1,4}\s+(.+?)\s*$/) ||
      line.match(/^\*\*([^\n*]{2,24})\*\*\s*[:：]?\s*$/) ||
      line.match(/^【([^】]{2,20})】\s*$/)
    if (m) {
      if (currentTitle || currentLines.some((l) => l.trim())) {
        flush()
      }
      currentTitle = m[1].replace(/[*`]/g, '').trim()
      currentLines = []
    } else {
      currentLines.push(line)
    }
  }
  flush()
  return sections
}

export function parseSectionsToBlocks(raw: string): ParsedAiSection[] {
  const rawSections = parseAiRawSections(raw)
  return rawSections.map((sec) => {
    const blocks: BlockItem[] = []
    for (const rawLine of sec.body.split('\n')) {
      const line = rawLine.trim()
      if (!line) continue
      const bulletMatch = line.match(/^[-*•]\s+(.+)$/) || line.match(/^\d+[.)]\s+(.+)$/)
      if (bulletMatch) {
        blocks.push({ kind: 'bullet', runs: parseInlineRuns(bulletMatch[1]) })
      } else {
        blocks.push({ kind: 'paragraph', runs: parseInlineRuns(line) })
      }
    }
    return { title: sec.title, rawBody: sec.body, blocks }
  })
}
