import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

export async function POST(req: Request) {
  const { deviceId, subscription, tz, blocks } = await req.json();
  if (!deviceId || !subscription?.endpoint || !Array.isArray(blocks)) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  const { error } = await db().from('push_devices').upsert({
    id: deviceId,
    subscription,
    tz: tz || 'UTC',
    blocks,
    updated_at: new Date().toISOString(),
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}