import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { browserPushEndpoint, parsePushSubscription } from "../lib/push.ts";

test("valida endpoints dos navegadores e chaves de inscrição", () => {
  const endpoint = "https://web.push.apple.com/a/test";
  const p256dh = Buffer.concat([Buffer.from([4]), Buffer.alloc(64)]).toString("base64url");
  const auth = Buffer.alloc(16).toString("base64url");
  assert.deepEqual(parsePushSubscription({ endpoint, keys: { p256dh, auth } }), { endpoint, p256dh, auth });
  assert.equal(parsePushSubscription({ endpoint, keys: { p256dh, auth: "a" } }), null);
  assert.equal(browserPushEndpoint("http://127.0.0.1/internal"), null);
  assert.equal(browserPushEndpoint("https://web.push.apple.com.example.org/a"), null);
  assert.equal(browserPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/key"), "https://updates.push.services.mozilla.com/wpush/v2/key");
});

test("o service worker exibe o aviso e abre a manutenção associada", async () => {
  const handlers = new Map<string, (event: Record<string, unknown>) => void>();
  let shown = { data: { url: "" }, tag: "" };
  let opened = "";
  const worker = {
    addEventListener: (name: string, listener: (event: Record<string, unknown>) => void) => handlers.set(name, listener),
    location: { origin: "https://mycar-br.vercel.app" },
    registration: { showNotification: async (_title: string, options: { data: { url: string }; tag: string }) => { shown = options; } },
    clients: { matchAll: async () => [], openWindow: async (url: string) => { opened = url; } },
  };
  runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), { self: worker, URL });
  let pending: Promise<unknown> | undefined;
  const waitUntil = (work: Promise<unknown>) => { pending = work; };
  const url = "/dashboard?view=manutencoes&service=fixture";
  handlers.get("push")!({ data: { json: () => ({ title: "MyCar", body: "Manutenção se aproximando.", url }) }, waitUntil });
  await pending;
  assert.equal(shown.tag, "mycar-maintenance");
  handlers.get("notificationclick")!({ notification: { close() {}, data: shown.data }, waitUntil });
  await pending;
  assert.equal(opened, "https://mycar-br.vercel.app" + url);

  const conversation = "/dashboard?view=comunidade&post=publication&comment=reply";
  handlers.get("push")!({ data: { json: () => ({ url: conversation, tag: "mycar-reply-publication" }) }, waitUntil });
  await pending;
  assert.equal(shown.tag, "mycar-reply-publication");
  handlers.get("notificationclick")!({ notification: { close() {}, data: shown.data }, waitUntil });
  await pending;
  assert.equal(opened, "https://mycar-br.vercel.app" + conversation);
});
