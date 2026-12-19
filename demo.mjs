// Only use synthetic data. Keep the printed ID out of public logs.
const base = new URL(process.argv[2] || "http://127.0.0.1:3080");
if (
  base.protocol !== "https:" &&
  !["127.0.0.1", "localhost"].includes(base.hostname)
)
  throw Error("HTTPS required");
let token = "";
async function api(path, method = "GET", data) {
  const res = await fetch(new URL(path, base), {
    method,
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw Error(path + " " + res.status);
  return res.json();
}
token = (await api("/sessions", "POST")).sessionId;
const steps = [
  { goal: "lose" },
  { age: 30, sex: "f" },
  { height: 165, weight: 65, target: 60 },
  { activity: "medium" },
];
for (const [revision, data] of steps.entries())
  await api("/assessment", "PUT", { step: revision + 1, revision, data });
const before = await api("/report");
if (Object.keys(before.report).join() !== "bmi")
  throw Error("Unexpected free response");
console.log("Free", before);
await api("/pay", "POST");
const after = await api("/report");
if (after.report.kcal !== 1874 || after.report.weeks !== 20)
  throw Error("Unexpected member report");
console.log("Member", after);
console.log("Synthetic paid sessionId:", token);
