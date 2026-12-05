const pushHosts = new Set([
  "fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com",
]);

export function browserPushEndpoint(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port || url.hash
    || url.pathname === "/") return null;
  if (!pushHosts.has(url.hostname) && !url.hostname.endsWith(".push.apple.com")
    && !url.hostname.endsWith(".notify.windows.com")) return null;
  return url.href;
}

function pushKey(value: unknown, bytes: number) {
  return typeof value === "string" && /^[A-Za-z0-9_-]+$/.test(value)
    && Buffer.from(value, "base64url").length === bytes ? value : null;
}

export function parsePushSubscription(input: unknown) {
  if (!input || typeof input !== "object" || !("endpoint" in input) || !("keys" in input)) return null;
  const endpoint = browserPushEndpoint(input.endpoint);
  const keys = input.keys;
  if (!keys || typeof keys !== "object" || !("p256dh" in keys) || !("auth" in keys)) return null;
  const p256dh = pushKey(keys.p256dh, 65);
  const auth = pushKey(keys.auth, 16);
  if (!endpoint || !p256dh || !auth || Buffer.from(p256dh, "base64url")[0] !== 4) return null;
  return { endpoint, p256dh, auth };
}
