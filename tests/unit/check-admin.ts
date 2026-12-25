/** Pure administration rules. Run: bun tests/unit/check-admin.ts */
import { ADMIN_FLAGS, ROLES, adminCacheHeaders, canChangeRole, healthLevel } from "@/backend/admin/index";

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, extra = "") => {
  if (ok) pass += 1;
  else {
    fail += 1;
    console.error(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
};

check("three roles", ROLES.join(",") === "learner,mentor,admin");
check("every flag has a description", ADMIN_FLAGS.every((flag) => flag.description.length > 5));
check("learner cannot change roles", canChangeRole({ actorRole: "learner", actorId: "a", targetId: "b", targetRole: "learner", nextRole: "admin" }).ok === false);
check("mentor cannot change roles", canChangeRole({ actorRole: "mentor", actorId: "a", targetId: "b", targetRole: "learner", nextRole: "admin" }).ok === false);
check("admin can promote another user", canChangeRole({ actorRole: "admin", actorId: "a", targetId: "b", targetRole: "learner", nextRole: "mentor" }).ok === true);
check("admin cannot demote self", canChangeRole({ actorRole: "admin", actorId: "a", targetId: "a", targetRole: "admin", nextRole: "learner" }).ok === false);
check("unknown role is refused", canChangeRole({ actorRole: "admin", actorId: "a", targetId: "b", targetRole: "learner", nextRole: "owner" as never }).ok === false);
check("admin cache is off", adminCacheHeaders()["cache-control"] === "no-store");
check("admin pages are noindex", adminCacheHeaders()["x-robots-tag"]?.includes("noindex") === true);
check("healthy database", healthLevel({ reachable: true, latencyMs: 40, backlog: 2 }) === "ok");
check("slow database warns", healthLevel({ reachable: true, latencyMs: 900, backlog: 2 }) === "warn");
check("unreachable database fails", healthLevel({ reachable: false, latencyMs: 0, backlog: 0 }) === "fail");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
