import * as webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';



interface Block {
  id: string;
  time: string;
  title: string;
  len?: string;
}

interface Device {
  id: string;
  subscription: webpush.PushSubscription;
  tz: string;
  blocks: Block[];
}

function localTime(now: Date, tz: string) {
  const format = (zone: string) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(now);
  try {
    return format(tz);
  } catch {
    return format('UTC'); // bad timezone name from a device
  }
}

export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || req.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY;

  if (!url || !secretKey || !vapidPublic || !vapidPrivate) {
    return NextResponse.json(
      { error: 'Missing environment variables. Check .env.local and restart the server.' },
      { status: 500 }
    );
  }

  webpush.setVapidDetails('mailto:you@example.com', vapidPublic, vapidPrivate);

  const supabase = createClient(url, secretKey);
  const { data, error } = await supabase.from('push_devices').select('*').returns<Device[]>();
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const now = new Date();
  let sent = 0;

  for (const device of data ?? []) {
    const hm = localTime(now, device.tz);

    for (const block of device.blocks) {
      if (block.time !== hm) continue;
      try {
        await webpush.sendNotification(
          device.subscription,
          JSON.stringify({
            title: `Śistu: ${block.title}`,
            body: block.len ? `${block.len} · tap to start` : 'Tap to start',
          })
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          await supabase.from('push_devices').delete().eq('id', device.id);
        }
      }
    }
  }

  return NextResponse.json({ sent });
}