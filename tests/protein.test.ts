import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

const create = vi.hoisted(() => vi.fn())
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { create }
  },
}))

import { generateDailyInsight, generateTaperPlan, generateWeeklyInsight } from '@/lib/claude'
import { getLatestWeightKg, proteinTargetG } from '@/lib/protein'

function fakeSupabase(result: { data: unknown; error: unknown }) {
  const calls: [string, ...unknown[]][] = []
  const query: Record<string, unknown> = {}
  for (const name of ['from', 'select', 'eq', 'gt', 'gte', 'order', 'limit']) {
    query[name] = (...args: unknown[]) => {
      calls.push([name, ...args])
      return query
    }
  }
  query.maybeSingle = async () => result
  return { client: query as unknown as SupabaseClient, calls }
}

const lastPrompt = (): string => create.mock.calls.at(-1)![0].messages[0].content

beforeEach(() => {
  create.mockReset().mockResolvedValue({ content: [{ type: 'text', text: 'ok' }] })
})

describe('proteinTargetG', () => {
  it('is 1.2 g per kg, rounded', () => {
    expect(proteinTargetG(100)).toBe(120)
    expect(proteinTargetG(72.4)).toBe(87)
  })

  it('assumes 80 kg only when there is no weight', () => {
    expect(proteinTargetG(null)).toBe(96)
  })
})

describe('getLatestWeightKg', () => {
  it('takes the newest log_date with a weight, with no date window', async () => {
    const { client, calls } = fakeSupabase({ data: { weight_kg: 104 }, error: null })
    expect(await getLatestWeightKg(client, 'user-1')).toBe(104)
    expect(calls).toContainEqual(['eq', 'user_id', 'user-1'])
    expect(calls).toContainEqual(['gt', 'weight_kg', 0])
    expect(calls).toContainEqual(['order', 'log_date', { ascending: false, nullsFirst: false }])
    expect(calls).toContainEqual(['limit', 1])
    expect(calls.map(([name]) => name)).not.toContain('gte')
  })

  it('returns null when nothing is logged or the query fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await getLatestWeightKg(fakeSupabase({ data: null, error: null }).client, 'u')).toBeNull()
    const failed = fakeSupabase({ data: null, error: { code: 'x', message: 'down' } })
    expect(await getLatestWeightKg(failed.client, 'u')).toBeNull()
  })
})

describe('AI prompts', () => {
  it('daily: uses the latest weight even when today has none', async () => {
    await generateDailyInsight({ log_date: '2026-12-29', protein_grams: 60 }, 100)
    expect(lastPrompt()).toContain('daily target: 120g based on body weight')
    expect(lastPrompt()).toContain('50% of target')
  })

  it('daily: uses the latest weight, not the weight on the log being saved', async () => {
    await generateDailyInsight({ log_date: '2026-01-01', weight_kg: 130 }, 100)
    expect(lastPrompt()).toContain('daily target: 120g')
  })

  it('daily: says when the target is assumed', async () => {
    await generateDailyInsight({ log_date: '2026-12-29' }, null)
    expect(lastPrompt()).toContain('daily target: 96g assuming 80kg')
  })

  it('weekly: uses the latest weight when the week has no weight logs', async () => {
    await generateWeeklyInsight([], {}, 100, [])
    expect(lastPrompt()).toContain('approximately 100kg')
    expect(lastPrompt()).toContain('protein target is 120g')
  })

  it('weekly: does not claim a weight when none is logged', async () => {
    await generateWeeklyInsight([], {}, null, [])
    expect(lastPrompt()).toContain('protein target is 96g')
    expect(lastPrompt()).not.toContain('approximately 80kg')
  })

  it('taper: gives the latest weight or says it is not logged', async () => {
    await generateTaperPlan({}, 100, {}, [])
    expect(lastPrompt()).toContain('Current weight: approximately 100 kg')
    await generateTaperPlan({}, null, {}, [])
    expect(lastPrompt()).toContain('Current weight: not logged')
  })
})
