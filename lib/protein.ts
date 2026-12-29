import type { SupabaseClient } from '@supabase/supabase-js'

export const DEFAULT_WEIGHT_KG = 80
export const PROTEIN_GRAMS_PER_KG = 1.2

/** Daily protein target in grams. Assumes 80 kg only when no weight is known. */
export function proteinTargetG(latestWeightKg: number | null): number {
  return Math.round((latestWeightKg ?? DEFAULT_WEIGHT_KG) * PROTEIN_GRAMS_PER_KG)
}

/**
 * The weight on the user's most recent log_date that has one, however old.
 * Returns null if there is none or the query fails.
 */
export async function getLatestWeightKg(
  supabase: SupabaseClient,
  userId: string
): Promise<number | null> {
  const { data, error } = await supabase
    .from('health_logs')
    .select('weight_kg')
    .eq('user_id', userId)
    .gt('weight_kg', 0)
    // log_date is nullable in production, and Postgres sorts nulls first on desc.
    .order('log_date', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    console.error('latest weight query failed:', error.code, error.message)
    return null
  }

  return data?.weight_kg ?? null
}
