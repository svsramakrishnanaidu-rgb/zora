#!/usr/bin/env bash
# Live HTTP smoke test for rewards, rooms, match settlement, guilds, forum.
# Needs the dev server on 127.0.0.1:3000. Uses two accounts and cookie jars.
set -u
BASE=http://127.0.0.1:3000
A=/tmp/zora-a.jar
B=/tmp/zora-b.jar
rm -f $A $B
STAMP=$(date +%s)
JSON='content-type: application/json'

say() { printf '\n== %s\n' "$1"; }

say "register A"
curl -s -c $A -X POST $BASE/api/auth/register -H "$JSON" -d "{\"email\":\"mp-a-$STAMP@example.com\",\"password\":\"Password12345\",\"name\":\"Alpha\"}" -o /tmp/reg-a.json -w 'status %{http_code}\n'
say "register B"
curl -s -c $B -X POST $BASE/api/auth/register -H "$JSON" -d "{\"email\":\"mp-b-$STAMP@example.com\",\"password\":\"Password12345\",\"name\":\"Beta\"}" -o /tmp/reg-b.json -w 'status %{http_code}\n'

say "claim D01 once and twice"
curl -s -b $A -X POST $BASE/api/rpg/claim -H "$JSON" -d '{"kind":"quest","code":"D01"}' -w '\n'
curl -s -b $A -X POST $BASE/api/rpg/claim -H "$JSON" -d '{"kind":"quest","code":"D01"}' -w '\n'

say "boss bonus before trial (expect 409)"
curl -s -b $A -X POST $BASE/api/rpg/claim -H "$JSON" -d '{"kind":"boss","chapter":4}' -w '\nstatus %{http_code}\n'

say "rpg state"
curl -s -b $A $BASE/api/rpg/state -w '\n'

say "create private room"
curl -s -b $A -X POST $BASE/api/mp/rooms -H "$JSON" -d "{\"mode\":\"duel\",\"difficulty\":\"easy\",\"visibility\":\"private\",\"language\":\"javascript\"}" -o /tmp/room-p.json -w 'status %{http_code}\n'
cat /tmp/room-p.json
PCODE=$(grep -o '"code":"[A-Z0-9]*"' /tmp/room-p.json | head -1 | cut -d'"' -f4)

say "private room must not be listed"
curl -s $BASE/api/mp/rooms -o /tmp/rooms.json -w 'status %{http_code}\n'
grep -q "$PCODE" /tmp/rooms.json && echo "FAIL private room leaked" || echo "OK private room hidden"

say "create public room"
curl -s -b $A -X POST $BASE/api/mp/rooms -H "$JSON" -d "{\"mode\":\"duel\",\"difficulty\":\"easy\",\"visibility\":\"public\",\"language\":\"javascript\"}" -o /tmp/room.json -w 'status %{http_code}\n'
cat /tmp/room.json
CODE=$(grep -o '"code":"[A-Z0-9]*"' /tmp/room.json | head -1 | cut -d'"' -f4)

say "B joins $CODE"
curl -s -b $B -X POST $BASE/api/mp/rooms/$CODE -H "$JSON" -d '{"action":"join"}' -o /tmp/join.json -w 'status %{http_code}\n'
say "A joins own room (idempotent)"
curl -s -b $A -X POST $BASE/api/mp/rooms/$CODE -H "$JSON" -d '{"action":"join"}' -o /dev/null -w 'status %{http_code}\n'

say "both ready"
curl -s -b $A -X POST $BASE/api/mp/rooms/$CODE -H "$JSON" -d '{"action":"ready","ready":true}' -o /dev/null -w 'A status %{http_code}\n'
curl -s -b $B -X POST $BASE/api/mp/rooms/$CODE -H "$JSON" -d '{"action":"ready","ready":true}' -o /dev/null -w 'B status %{http_code}\n'

say "start"
curl -s -b $A -X POST $BASE/api/mp/rooms/$CODE -H "$JSON" -d '{"action":"start"}' -o /tmp/start.json -w 'status %{http_code}\n'
cat /tmp/start.json | head -c 300; echo

say "A submits fast clean finish"
curl -s -b $A -X POST $BASE/api/mp/rooms/$CODE -H "$JSON" -d '{"action":"submit","passed":3,"total":3,"progress":100,"finished":true}' -w '\n'
say "A cannot submit twice"
curl -s -b $A -X POST $BASE/api/mp/rooms/$CODE -H "$JSON" -d '{"action":"submit","passed":3,"total":3,"progress":100,"finished":true}' -w '\n'
say "B submits partial finish"
curl -s -b $B -X POST $BASE/api/mp/rooms/$CODE -H "$JSON" -d '{"action":"submit","passed":2,"total":3,"progress":66,"finished":true}' -w '\n'

say "final state"
curl -s -b $A $BASE/api/mp/rooms/$CODE -o /tmp/state.json -w 'status %{http_code}\n'
grep -o '"status":"[a-z]*"' /tmp/state.json | head -2
grep -o '"score":[0-9]*' /tmp/state.json

say "SSE stream (4 seconds)"
curl -s -N --max-time 4 -b $A $BASE/api/mp/rooms/$CODE/stream | head -6

say "matchmaking A waits, B pairs"
curl -s -b $A -X POST $BASE/api/mp/matchmake -H "$JSON" -d '{"mode":"duel","difficulty":"normal","language":"javascript"}' -o /tmp/mm-a.json -w 'A status %{http_code}\n'
cat /tmp/mm-a.json; echo
curl -s -b $B -X POST $BASE/api/mp/matchmake -H "$JSON" -d '{"mode":"duel","difficulty":"normal","language":"javascript"}' -o /tmp/mm-b.json -w 'B status %{http_code}\n'
cat /tmp/mm-b.json; echo

say "forum thread, reply, vote"
curl -s -b $A -X POST $BASE/api/community -H "$JSON" -d '{"action":"thread","title":"Why does my loop skip the last item?","body":"I used less-than instead of less-or-equal. The last index never runs. What is the safe rule?","kind":"question","tags":["loops"]}' -o /tmp/thread.json -w 'status %{http_code}\n'
TID=$(grep -o '"id":"[a-f0-9-]*"' /tmp/thread.json | head -1 | cut -d'"' -f4)
echo "thread $TID"
curl -s -b $B -X POST $BASE/api/community -H "$JSON" -d "{\"action\":\"reply\",\"threadId\":\"$TID\",\"body\":\"Use the length as the bound, then read item at index. The rule is index < length.\"}" -o /dev/null -w 'reply status %{http_code}\n'
curl -s -b $B -X POST $BASE/api/community -H "$JSON" -d "{\"action\":\"vote\",\"threadId\":\"$TID\"}" -w '\n'
curl -s "$BASE/api/community?thread=$TID" -o /tmp/thread-detail.json -w 'detail status %{http_code}\n'
grep -o '"body":"[^"]*"' /tmp/thread-detail.json | head -2

say "guild create and join"
curl -s -b $A -X POST $BASE/api/guilds -H "$JSON" -d "{\"name\":\"Server Guards $STAMP\",\"tag\":\"SG$STAMP\",\"description\":\"Test guild\"}" -o /tmp/guild.json -w 'status %{http_code}\n'
GID=$(grep -o '"id":"[a-f0-9-]*"' /tmp/guild.json | head -1 | cut -d'"' -f4)
curl -s -b $B -X POST $BASE/api/guilds/$GID -H "$JSON" -d '{"action":"join"}' -w '\n'
curl -s $BASE/api/guilds/$GID -o /tmp/guild-detail.json -w 'detail status %{http_code}\n'
grep -o '"name":"[^"]*"' /tmp/guild-detail.json | head -3

say "notifications quiet hours"
NOW_START=$(date -u +%H:%M)
curl -s -b $A -X PATCH $BASE/api/notifications -H "$JSON" -d "{\"prefs\":{\"quietHours\":{\"enabled\":true,\"start\":\"00:00\",\"end\":\"23:59\"}}}" -o /dev/null -w 'prefs status %{http_code}\n'
curl -s -b $A -X PATCH $BASE/api/notifications -H "$JSON" -d '{"test":true}' -w '\n'
echo "quiet window start $NOW_START"

say "leaderboard"
curl -s "$BASE/api/leaderboard?scope=global" -w '\n' | head -c 400
echo
