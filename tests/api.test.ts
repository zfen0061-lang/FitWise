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
    { age: 17 },
    { age: 71 },
    { height: 0 },
    { height: 251 },
    { weight: NaN },
    { weight: Infinity },
    { age: "30" },
    { weight: 65.11 },
    { target: 70 },
    { target: 29 },
    { target: -1 },
    { height: null },
    { weight: 201 },
    { age: 20.2 },
    { extra: 1 },
  ])
    assert.throws(() => calculate({ ...person, ...patch } as any));
  for (const age of [20, 70])
    assert.ok(calculate({ ...person, age }).kcal! > 0);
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

import { chinaDay, shift } from "../src/plan.ts";
const params = {
  minutes: 20,
  place: "home",
  gear: "none",
  routine: "desk",
  food: "canteen",
  diet: "plant",
};
test("plan access, diet, calendar, isolated swaps, idempotent check-ins and weight changes", async () => {
  const k = await session(),
    today = chinaDay();
  for (const [i, d] of parts.entries()) await save(k, i + 1, d);
  const plan = await call("/plan", k, "PUT", params);
  assert.equal(plan.days.length, 1);
  assert.equal(plan.days[0].move.mins, 20);
  assert.ok(plan.days[0].noon.title.includes("豆腐"));
  const put = (change: unknown, day = today, status = 200) =>
    call("/journal", k, "PUT", { day, change }, status);
  await put({ weight: 25 }, today, 422);
  await put({ weight: 65 }, shift(today, 1), 422);
  await put({ item: "move", done: true }, shift(today, -1), 422);
  await put({ item: "move", done: true });
  await put({ item: "move", done: true });
  const swapped = await put({ swap: "noon", choice: 1 });
  assert.notEqual(swapped.days[0].noon.title, plan.days[0].noon.title);
  assert.equal(swapped.logs[0].flags.move, true);
  await put({ weight: 61.2 });
  assert.equal((await put({ weight: 60.5 })).logs[0].weight, 60.5);
  assert.equal((await put({ weight: null })).logs[0].weight, null);
  await call("/pay", k, "POST");
  const week = await call("/plan", k, "PUT", {
    ...params,
    place: "out",
    minutes: 10,
  });
  assert.equal(week.days.length, 7);
  assert.ok(week.days.every((d: any) => d.move.mins <= 10));
  assert.equal(week.days[0].move.title, "公园散步");
  const other = await session();
  for (const [i, d] of parts.entries()) await save(other, i + 1, d);
  assert.deepEqual((await call("/plan", other)).logs, []);
  await call("/plan", other, "PUT", { ...params, minutes: 17 }, 422);
});
test("young adults and expanded height and weight range get activity plans without calorie targets", async () => {
  for (const height of [130, 250])
    assert.equal(
      calculate({ ...person, age: 18, height, weight: 35, target: 30 }).mode,
      "habits",
    );
  const k = await session();
  for (const [i, d] of parts.entries())
    await save(k, i + 1, i === 1 ? { age: 18, sex: "f" } : d);
  const r = await call("/report", k);
  assert.equal(r.report.kcal, undefined);
  assert.equal((await call("/plan", k, "PUT", params)).days.length, 7);
  await call("/pay", k, "POST", {}, 409);
});
