// Run with bun scripts/verify-profile-save.ts. No network or account required.
import assert from "node:assert/strict";
import { DEFAULT_PROFILE_CONFIG } from "@/packages/shared/profile-config";
import { saveProfileAppearance } from "@/frontend/lib/profile-save";

const draft = { ...DEFAULT_PROFILE_CONFIG, bannerSource: "twilight" } as const;
const account = { userId: "learner", guest: false };
const saved = { signedIn: true, userId: account.userId, config: draft };
const expired = () => Response.json({ signedIn: false, ok: false }, { status: 401 });
const lost = () => new DOMException("Request timed out", "AbortError");

async function verify() {
  const requests: RequestInit[] = [];
  const replies: (Response | Error)[] = [];
  const storage = new Map<string, string>();
  const originalFetch = globalThis.fetch;
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: { setItem: (k: string, value: string) => storage.set(k, value) } },
  });
  globalThis.fetch = (async (_url, init = {}) => {
    requests.push(init);
    const reply = replies.shift();
    if (reply instanceof Response) return reply;
    throw reply ?? new Error("Unexpected request");
  }) as typeof fetch;

  try {
    replies.push(Response.json({ ok: true, ...saved }));
    assert.equal((await saveProfileAppearance(draft, account)).ok, true);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].method, "PUT");
    assert.deepEqual(JSON.parse(String(requests[0].body)), draft);

    replies.push(Response.json({ ok: false }, { status: 503 }), expired());
    assert.equal((await saveProfileAppearance(draft, account)).ok, false);
    assert.equal((await saveProfileAppearance(draft, account)).ok, false);
    assert.equal(requests.length, 3);
    assert.equal(storage.size, 0);

    for (const [readback, expected] of [
      [saved, true],
      [{ ...saved, userId: "other" }, false],
      [{ ...saved, signedIn: false }, false],
      [{ ...saved, config: DEFAULT_PROFILE_CONFIG }, false],
      [null, false],
    ] as const) {
      requests.length = 0;
      replies.push(lost(), readback ? Response.json(readback) : lost());
      assert.equal((await saveProfileAppearance(draft, account)).ok, expected);
      assert.deepEqual(requests.map((req) => req.method ?? "GET"), ["PUT", "GET"]);
      assert.equal(requests[1].cache, "no-store");
    }

    replies.push(new Response("{"), Response.json(saved));
    assert.equal((await saveProfileAppearance(draft, account)).ok, true);
    assert.equal(storage.size, 0);

    replies.push(expired());
    const local = await saveProfileAppearance(draft, { userId: null, guest: true });
    assert.ok(local.ok && local.localOnly);
    assert.deepEqual(JSON.parse(storage.get("zora.appearance")!), draft);
    assert.equal(replies.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
}

verify().then(() => console.log("Profile save checks passed."));
