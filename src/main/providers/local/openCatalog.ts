// Curated open-source wordbook directory — zero bundled words; fetched on demand at runtime.
// Source catalog: https://github.com/RealKai42/qwerty-learner (open-source community wordlists)
import type { OpenWordBookItem } from '@shared/types'

export const OPEN_WORDBOOK_CATALOG: OpenWordBookItem[] = [
  {
    id: 'cet4',
    name: '大学英语四级（CET-4）',
    category: '考试',
    desc: '四级核心高频词，含英美音标与中文释义',
    approxCount: 2600,
    file: 'CET4_T.json',
    source: 'qwerty-learner'
  },
  {
    id: 'cet6',
    name: '大学英语六级（CET-6）',
    category: '考试',
    desc: '六级核心高频词，含英美音标与中文释义',
    approxCount: 2300,
    file: 'CET6_T.json',
    source: 'qwerty-learner'
  },
  {
    id: 'kaoyan',
    name: '考研英语核心词汇',
    category: '考试',
    desc: '研究生入学考试高频词表',
    approxCount: 3700,
    file: 'KaoYan_3_T.json',
    source: 'qwerty-learner'
  },
  {
    id: 'ielts',
    name: '雅思核心词汇（IELTS）',
    category: '留学',
    desc: '雅思听读写高频核心词汇',
    approxCount: 3500,
    file: 'IELTS_3_T.json',
    source: 'qwerty-learner'
  },
  {
    id: 'toefl',
    name: '托福核心词汇（TOEFL）',
    category: '留学',
    desc: '托福学术与阅读高频核心词汇',
    approxCount: 4200,
    file: 'TOEFL_3_T.json',
    source: 'qwerty-learner'
  },
  {
    id: 'gre',
    name: 'GRE 核心词汇',
    category: '留学',
    desc: 'GRE 进阶学术高频词表',
    approxCount: 6500,
    file: 'GRE_3_T.json',
    source: 'qwerty-learner'
  },
  {
    id: 'it-words',
    name: '程序员计算机高频词',
    category: '开发',
    desc: '开发文档、报错与技术阅读常用英文词汇',
    approxCount: 1600,
    file: 'it-words.json',
    source: 'qwerty-learner'
  },
  {
    id: 'bec',
    name: '商务英语核心（BEC）',
    category: '职场',
    desc: '外企邮件、会议与商业场景常用词',
    approxCount: 2700,
    file: 'BEC_2_T.json',
    source: 'qwerty-learner'
  },
  {
    id: 'gaozhong',
    name: '高考英语核心词汇',
    category: '基础',
    desc: '高中阶段常用高频词表',
    approxCount: 3500,
    file: 'GaoZhongluan_2_T.json',
    source: 'qwerty-learner'
  },
  {
    id: 'chuzhong',
    name: '中考英语核心词汇',
    category: '基础',
    desc: '初中阶段基础核心词表',
    approxCount: 1600,
    file: 'ChuZhongluan_2_T.json',
    source: 'qwerty-learner'
  }
]

const RAW_BASES = [
  'https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/',
  'https://ghfast.top/https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/'
]

export async function fetchOpenWordbookText(
  id: string
): Promise<{ item: OpenWordBookItem; text: string }> {
  const item = OPEN_WORDBOOK_CATALOG.find((b) => b.id === id)
  if (!item) {
    throw new Error(`未找到开源词书：${id}`)
  }

  let lastErr = ''
  for (const base of RAW_BASES) {
    try {
      const res = await fetch(`${base}${encodeURIComponent(item.file)}`, {
        headers: { 'User-Agent': 'Vocap/1.3' },
        signal: AbortSignal.timeout(20_000)
      })
      if (res.ok) {
        const text = await res.text()
        if (text.trim().length > 20) {
          return { item, text }
        }
      }
      lastErr = `HTTP ${res.status}`
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err)
    }
  }
  throw new Error(`下载开源词书失败（${lastErr || '网络异常'}）`)
}
