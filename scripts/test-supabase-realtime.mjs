import { createClient } from "@supabase/supabase-js";

process.loadEnvFile?.(".env.local");
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
console.log("env", Boolean(url), Boolean(key));
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const publicId = "h_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
const appUserId = crypto.randomUUID();
const { error: insertError } = await supabase.from("hunter_directory").upsert({
  public_id: publicId,
  app_user_id: appUserId,
  display_name: "Realtime Probe",
  level: 1,
  rank: "E",
});
console.log("insert", insertError?.message ?? "ok");

const { data: rpc, error: rpcError } = await supabase.rpc("world_hunters_page", {
  p_search: "Realtime",
  p_status: "all",
  p_rank: null,
  p_level_min: null,
  p_level_max: null,
  p_sort: "online",
  p_online: [publicId],
  p_cursor: null,
  p_limit: 30,
});
console.log("rpc", rpcError?.message ?? JSON.stringify(rpc));

let pageEventResolve;
const pageEvent = new Promise((resolve) => (pageEventResolve = resolve));
let presenceResolve;
const presenceSeen = new Promise((resolve) => (presenceResolve = resolve));

const observerClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const observer = observerClient.channel("world-hunters:probe", { config: { private: true } });
observer
  .on("presence", { event: "sync" }, () => {
    const state = observer.presenceState();
    console.log("observer presence", JSON.stringify(state));
    if (Object.keys(state).length > 0) presenceResolve(state);
  })
  .on("postgres_changes", { event: "*", schema: "public", table: "hunter_directory" }, (payload) => {
    console.log("change", payload.eventType, payload.new?.public_id);
    pageEventResolve(payload);
  });
await new Promise((resolve, reject) => {
  observer.subscribe((status, err) => {
    console.log("observer status", status, err?.message ?? "");
    if (status === "SUBSCRIBED") resolve();
    if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(new Error(status));
  });
});

const connectionKey = `${publicId}:${crypto.randomUUID()}`;
const trackerClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const tracker = trackerClient.channel("world-hunters:probe", {
  config: { private: true, presence: { key: connectionKey } },
});
await new Promise((resolve, reject) => {
  tracker.subscribe(async (status, err) => {
    console.log("tracker status", status, err?.message ?? "");
    if (status === "SUBSCRIBED") {
      const result = await tracker.track({ publicId, connectionId: connectionKey });
      console.log("track", result);
      resolve();
    }
    if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(new Error(status));
  });
});

const state = await Promise.race([presenceSeen, new Promise((_, reject) => setTimeout(() => reject(new Error("presence timeout")), 8000))]);
console.log("presence ok", Object.keys(state).length);

await supabase.from("hunter_directory").update({ level: 10, rank: "D" }).eq("public_id", publicId);
const change = await Promise.race([pageEvent, new Promise((_, reject) => setTimeout(() => reject(new Error("change timeout")), 8000))]);
console.log("change ok", change.eventType, change.new.level);

await tracker.untrack();
await tracker.unsubscribe();
await new Promise((resolve) => setTimeout(resolve, 500));
console.log("after untrack", JSON.stringify(observer.presenceState()));
await observer.unsubscribe();
await supabase.from("hunter_directory").delete().eq("public_id", publicId);
await supabase.removeAllChannels();
process.exit(0);
