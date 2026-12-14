export interface TextSegment {
  text: string
  highlight: boolean
}

export function splitSyllables(w: string): string {
  const word = String(w || '')
  if (word.length < 4 || word.includes(' ')) return word
  const low = word.toLowerCase()
  const isVowel = (c: string): boolean => 'aeiouy'.includes(c)
  const marks: Array<[number, number]> = []
  let i = 0
  while (i < low.length) {
    if (isVowel(low[i])) {
      let j = i + 1
      while (j < low.length && isVowel(low[j])) j++
      marks.push([i, j])
      i = j
    } else {
      i++
    }
  }
  if (marks.length < 2) return word
  const cuts: number[] = []
  for (let k = 1; k < marks.length; k++) {
    const a = marks[k - 1][1]
    const b = marks[k][0]
    const gap = b - a
    if (gap <= 0) continue
    const cut = gap <= 2 ? a + 1 : a + Math.ceil(gap / 2)
    if (cut > 0 && cut < word.length && !cuts.includes(cut)) {
      cuts.push(cut)
    }
  }
  let out = ''
  let prev = 0
  for (const c of cuts) {
    out += word.slice(prev, c) + '·'
    prev = c
  }
  return out + word.slice(prev)
}

export function highlightSegments(text: string, word: string): TextSegment[] {
  if (!text || !word) return [{ text: text || '', highlight: false }]
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  try {
    const re = new RegExp(`(${escaped}(?:s|es|ed|ing|d)?)`, 'ig')
    const parts = text.split(re)
    return parts
      .filter((p) => p.length > 0)
      .map((part) => ({
        text: part,
        highlight: new RegExp(`^${escaped}(?:s|es|ed|ing|d)?$`, 'i').test(part)
      }))
  } catch {
    return [{ text, highlight: false }]
  }
}

export interface SentenceToken {
  text: string
  isWord: boolean
  isTarget: boolean
}

export function tokenizeSentence(text: string, targetWord: string): SentenceToken[] {
  if (!text) return []
  const escaped = targetWord ? targetWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : ''
  const targetRe = escaped ? new RegExp(`^${escaped}(?:s|es|ed|ing|d)?$`, 'i') : null
  const parts = text.split(/([A-Za-z]+(?:'[A-Za-z]+)?)/g)
  return parts
    .filter((p) => p.length > 0)
    .map((part) => {
      const isWord = /^[A-Za-z]/.test(part)
      return {
        text: part,
        isWord,
        isTarget: !!(isWord && targetRe && targetRe.test(part))
      }
    })
}

export function parseRootHighlight(hl: string): TextSegment[] {
  if (!hl) return []
  const parts = hl.split(/(<b>.*?<\/b>)/g)
  return parts
    .filter((p) => p.length > 0)
    .map((p) => {
      if (p.startsWith('<b>') && p.endsWith('</b>')) {
        return { text: p.slice(3, -4), highlight: true }
      }
      return { text: p, highlight: false }
    })
}
