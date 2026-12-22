import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

// Daily Vercel cron. Supabase pauses free projects after 7 idle days, which
// takes sign-in down, so run a small query every day to keep the project active.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { error } = await createServiceRoleClient()
    .from('users_profile')
    .select('id')
    .limit(1)

  if (error) {
    console.error('keep-alive query failed:', error)
    return NextResponse.json({ ok: false }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
