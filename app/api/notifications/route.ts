import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { getNotificationPrefs, listNotifications, notifyUser, saveNotificationPrefs } from "@/backend/mp/server";
import { DEFAULT_NOTIFICATION_PREFS, type NotificationPrefs } from "@/backend/mp/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await currentSession();
  if (!user) return json(200, { signedIn: false, items: [], prefs: DEFAULT_NOTIFICATION_PREFS });
  try {
    const [items, prefs] = await Promise.all([listNotifications(user.id), getNotificationPrefs(user.id)]);
    return json(200, { signedIn: true, items, prefs });
  } catch {
    return json(503, { error: "db_not_configured", signedIn: true, items: [], prefs: DEFAULT_NOTIFICATION_PREFS });
  }
});

export const PATCH = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required" });
  const body = await readJson<{ prefs?: Partial<NotificationPrefs>; test?: boolean }>(request);
  if (body.test) {
    const sent = await notifyUser(user.id, "other", "This is a test notification. Quiet hours are respected.", "/lobby");
    return json(200, { sent, note: sent ? "Notification stored." : "Held by your notification settings or quiet hours." });
  }
  const current = await getNotificationPrefs(user.id);
  const next: NotificationPrefs = {
    ...current,
    ...body.prefs,
    quietHours: { ...current.quietHours, ...(body.prefs?.quietHours ?? {}) },
  };
  await saveNotificationPrefs(user.id, next);
  return json(200, { prefs: next });
});
