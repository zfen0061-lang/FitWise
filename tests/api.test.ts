import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { app } from "../src/app.ts";
import { database } from "../src/db.ts";
import { calculate } from "../src/health.ts";
const db = await database(process.env.TEST_DATABASE_URL);
const s = app(db).listen(0, "127.0.0.1");
await once(s, "listening");
after(async () => {
  s.close();
  await db.close();
});
async function call(
  url: string,
  key = "",
  method = "GET",
  body?: unknown,
  status = 200,
) {
  const a = s.address() as { port: number };
  const r = await fetch("http://127.0.0.1:" + a.port + url, {
    method,
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const json = await r.json();
  assert.equal(r.status, status, JSON.stringify(json));
  return json;
}
const session = async () =>
  (await call("/sessions", "", "POST", {}, 201)).sessionId;
const save = (
  key: string,
  step: number,
  data: unknown,
  revision = step - 1,
  status = 200,
) => call("/assessment", key, "PUT", { step, data, revision }, status);
const parts = [
  { goal: "lose" },
  { age: 30, sex: "f" },
  { height: 165, weight: 65, target: 60 },
  { activity: "medium" },
] as const;
const person = { ...parts[0], ...parts[1], ...parts[2], ...parts[3] };
test("fixed date, units, rounding and formula", () => {
  assert.deepEqual(calculate(person, new Date("2026-01-01Z")), {
    bmi: 23.9,
    kcal: 1874,
    resting: 1370,
    weeks: 20,
    date: "2026-05-21",
    factor: 1.55,
  });
  assert.equal(calculate({ ...person, weight: 65.1 }).weeks, 21);
  assert.equal(calculate({ ...person, goal: "keep", target: 65 }).weeks, 0);
  assert.equal(
    calculate({ ...person, goal: "gain", target: 66, sex: "m" }).weeks,
    4,
  );
});
test("boundaries, nonfinite, hostile types and inconsistent goals", () => {
  for (const patch of [
    { age: 19 },
    { age: 71 },
    { height: 0 },
    { height: 211 },
    { weight: NaN },
    { weight: Infinity },
    { age: "30" },
    { weight: 65.11 },
    { target: 70 },
    { target: 35 },
    { target: -1 },
    { height: null },
    { weight: 201 },
    { age: 20.2 },
    { extra: 1 },
  ])
    assert.throws(() => calculate({ ...person, ...patch } as any));
  for (const age of [20, 70]) assert.ok(calculate({ ...person, age }).kcal > 0);
});
test("ordering, strict schemas, duplicate retry and concurrent writers", async () => {
  const k = await session();
  await save(k, 2, parts[1], 0, 409);
  await save(k, 1, { goal: "lose", subscription_status: "active" }, 0, 422);
  await save(k, 1, { goal: "' OR true --" }, 0, 422);
  await save(k, 1, parts[0]);
  assert.equal((await save(k, 1, parts[0])).revision, 1);
  const results = await Promise.allSettled([
    save(k, 2, parts[1]),
    save(k, 2, { ...parts[1], age: 40 }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await call("/assessment", k)).revision, 2);
  await save(k, 1, { goal: "gain" }, 0, 409);
});
test("resume, isolate users, prevent premium leaks, unlock, recalculate and erase", async () => {
  const k = await session(),
    other = await session();
  await call("/report", "", "GET", undefined, 401);
  await call("/report", "f".repeat(64), "GET", undefined, 401);
  await call("/pay", k, "POST", {}, 409);
  for (const [i, d] of parts.entries()) {
    await save(k, i + 1, d);
    assert.deepEqual(
      (await call("/assessment", k)).answers,
      Object.assign({}, ...parts.slice(0, i + 1)),
    );
  }
  assert.deepEqual(await call("/report", k), {
    subscription_status: "free",
    report: { bmi: 23.9 },
  });
  assert.equal((await call("/assessment", k)).report, undefined);
  await Promise.all([1, 2].map(() => call("/pay", k, "POST")));
  assert.equal((await call("/report", k)).report.kcal, 1874);
  assert.equal((await call("/assessment", other)).subscription_status, "free");
  await call("/report", other, "GET", undefined, 409);
  await save(k, 1, { goal: "gain" }, 4);
  await call("/report", k, "GET", undefined, 409);
  await save(k, 3, { ...parts[2], target: 68 }, 5);
  assert.equal((await call("/report", k)).report.weeks, 12);
  await call("/assessment", k, "DELETE");
  await call("/report", k, "GET", undefined, 401);
});
