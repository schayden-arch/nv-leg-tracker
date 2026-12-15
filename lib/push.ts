import webpush from "web-push";
import { getPool } from "@/lib/db";

export function pushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
}

function client() {
  if (!pushConfigured()) return null;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT as string, process.env.VAPID_PUBLIC_KEY as string, process.env.VAPID_PRIVATE_KEY as string);
  return webpush;
}

export async function notify(title: string, body: string, href = "/inbox") {
  const push = client();
  if (!push) return;
  const subs = await getPool().query("select endpoint, p256dh, auth from push_subscriptions");
  for (const sub of subs.rows) {
    await push.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify({ title, body, href }),
    ).catch(async (error: { statusCode?: number }) => {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await getPool().query("delete from push_subscriptions where endpoint = $1", [sub.endpoint]);
      }
    });
  }
}

export async function dueReminders() {
  const result = await getPool().query(
    `update tasks set reminder_sent = true
     where reminder_at is not null and reminder_at <= now() and reminder_sent = false and status is distinct from 'Done'
     returning id, title`,
  );
  const tasks = result.rows as Array<{ id: string; title: string }>;
  const push = client();
  if (push && tasks.length) {
    const subs = await getPool().query("select endpoint, p256dh, auth from push_subscriptions");
    for (const task of tasks) {
      for (const sub of subs.rows) {
        await push.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ title: "Bill Desk", body: task.title }),
        ).catch(async (error: { statusCode?: number }) => {
          if (error.statusCode === 404 || error.statusCode === 410) {
            await getPool().query("delete from push_subscriptions where endpoint = $1", [sub.endpoint]);
          }
        });
      }
    }
  }
  return tasks;
}
