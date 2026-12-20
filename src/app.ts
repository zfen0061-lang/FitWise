import { preferences, entry, schedule, chinaDay, shift } from "./plan.ts";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { createHash, randomUUID, randomBytes } from "node:crypto";
import { z } from "zod";
import { steps, profile, mismatch, calculate } from "./health.ts";
import type { DB } from "./db.ts";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
class Failure extends Error {
  status: number;
  constructor(status: number, msg: string) {
    super(msg);
    this.status = status;
  }
}
const change = z.strictObject({
  step: z.int().min(1).max(4),
  revision: z.int().nonnegative(),
  data: z.unknown(),
});
export function app(db: DB) {
  const api = express();
  if (process.env.RENDER === "true") api.set("trust proxy", 1);
  api.use(helmet(), express.static("public"), express.json({ limit: "4kb" }));
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.get("/healthz", async (_, res) => {
    await db.transaction((q) => q("SELECT 1"));
    res.json({ ok: true });
  });
  api.use(
    rateLimit({
      windowMs: 60000,
      limit: 120,
      message: { error: "操作频繁，请稍后重试" },
    }),
  );
  api.post(
    "/sessions",
    rateLimit({ windowMs: 60000, limit: 15 }),
    async (_, res) => {
      const sessionId = randomBytes(32).toString("hex"),
        id = randomUUID();
      await db.transaction(async (q) => {
        await q("INSERT INTO users(id,token_hash) VALUES ($1,$2)", [
          id,
          hash(sessionId),
        ]);
        await q("INSERT INTO assessments(user_id) VALUES ($1)", [id]);
        await q("INSERT INTO subscriptions(user_id) VALUES ($1)", [id]);
      });
      res.status(201).json({ sessionId });
    },
  );
  api.all(
    ["/assessment", "/pay", "/report", "/plan", "/journal"],
    async (req, res) => {
      const token = /^Bearer ([a-f0-9]{64})$/.exec(
        req.get("authorization") || "",
      )?.[1];
      if (!token) throw new Failure(401, "测评凭证无效");
      const result = await db.transaction(async (q) => {
        const row = (
          await q(
            `SELECT a.*,s.subscription_status FROM users u
       JOIN assessments a ON u.id=a.user_id JOIN subscriptions s ON u.id=s.user_id
       WHERE u.token_hash=$1 FOR UPDATE OF a,s`,
            [hash(token)],
          )
        ).rows[0];
        if (!row) throw new Failure(401, "测评已清除，请重新开始");
        const id = row.user_id;
        let { answers, report, revision, subscription_status } = row;
        const state = () => ({
          answers,
          revision,
          subscription_status,
          complete: !!report,
        });
        if (req.path === "/plan" || req.path === "/journal") {
          if (!report) throw new Failure(409, "先完成测评");
          const today = chinaDay();
          if (req.path === "/plan" && req.method === "PUT") {
            const settings = preferences.parse(req.body);
            await q(
              "INSERT INTO preferences(user_id,settings,start_date) VALUES ($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET settings=excluded.settings",
              [id, JSON.stringify(settings), today],
            );
          } else if (req.path === "/journal" && req.method === "PUT") {
            const { day, change } = entry.parse(req.body);
            if (day > today || day < shift(today, -29))
              throw new Failure(422, "仅能记录今天或过去 29 天");
            if ("weight" in change) {
              await q(
                "INSERT INTO journal(user_id,day,weight) VALUES ($1,$2,$3) ON CONFLICT(user_id,day) DO UPDATE SET weight=excluded.weight",
                [id, day, change.weight],
              );
            } else {
              if (day !== today)
                throw new Failure(422, "只能打卡或调整今天的任务");
              const patch =
                "item" in change
                  ? { [change.item]: change.done }
                  : {
                      ["swap_" + change.swap]: change.choice,
                      [change.swap]: false,
                    };
              await q(
                "INSERT INTO journal(user_id,day,flags) VALUES ($1,$2,$3) ON CONFLICT(user_id,day) DO UPDATE SET flags=journal.flags || excluded.flags",
                [id, day, JSON.stringify(patch)],
              );
            }
          } else if (req.path !== "/plan" || req.method !== "GET")
            throw new Failure(405, "请求方法不支持");
          const pref = (
            await q(
              "SELECT settings,start_date::text AS start FROM preferences WHERE user_id=$1",
              [id],
            )
          ).rows[0];
          const logs = (
            await q(
              "SELECT day::text AS day, weight::float8 AS weight, flags FROM journal WHERE user_id=$1 AND day>=$2 ORDER BY day",
              [id, shift(today, -29)],
            )
          ).rows;
          const full =
            subscription_status === "active" || report.mode === "habits";
          return {
            today,
            logs,
            settings: pref?.settings ?? null,
            start: pref?.start,
            days: pref
              ? schedule(answers, pref.settings, pref.start, today, logs, full)
              : [],
          };
        }

        if (req.path === "/assessment") {
          if (req.method === "GET") return state();
          if (req.method === "DELETE") {
            await q("DELETE FROM users WHERE id=$1", [id]);
            return { deleted: true };
          }
          if (req.method === "PUT") {
            const body = change.parse(req.body);
            const index = body.step - 1;
            const data = steps[index].parse(body.data);
            if (
              steps
                .slice(0, index)
                .some((s) => !Object.keys(s.shape).every((k) => k in answers))
            )
              throw new Failure(409, "请按顺序填写");
            const same = Object.entries(data).every(
              ([k, v]) => answers[k] === v,
            );
            if (same) return state();
            if (body.revision !== revision)
              throw new Failure(409, "另一页面已更新，请刷新后继续");
            answers = { ...answers, ...data };
            if (index === 0 && mismatch(answers)) {
              delete answers.target;
            }
            const reason = mismatch(answers);
            if (reason) throw new Failure(422, reason);
            const full = profile.safeParse(answers);
            report = full.success ? calculate(full.data) : null;
            revision++;
            await q(
              "UPDATE assessments SET answers=$2,revision=$3,report=$4,updated_at=now() WHERE user_id=$1",
              [
                id,
                JSON.stringify(answers),
                revision,
                report ? JSON.stringify(report) : null,
              ],
            );
            return state();
          }
        }
        if (req.path === "/pay" && req.method === "POST") {
          if (!report) throw new Failure(409, "请先完成测评");
          if (report.mode === "habits")
            throw new Failure(409, "习惯计划免费使用，无需解锁");
          await q(
            "UPDATE subscriptions SET subscription_status='active',paid_at=now() WHERE user_id=$1 AND subscription_status='free'",
            [id],
          );
          return { subscription_status: "active" };
        }
        if (req.path === "/report" && req.method === "GET") {
          if (!report) throw new Failure(409, "请先完成测评");
          return {
            subscription_status,
            report:
              report.mode === "habits" || subscription_status === "active"
                ? report
                : { bmi: report.bmi },
          };
        }
        throw new Failure(405, "请求方法不支持");
      });
      res.json(result);
    },
  );
  api.use((_, res) => {
    res.status(404).json({ error: "路径不存在" });
  });
  const errors: express.ErrorRequestHandler = (err, _req, res, _next) => {
    const status =
      err instanceof Failure
        ? err.status
        : err instanceof z.ZodError
          ? 422
          : [400, 413].includes(err.status)
            ? err.status
            : 500;
    if (status === 500) console.error("Request failed", err.code || err.name);
    res.status(status).json({
      error:
        err instanceof Failure
          ? err.message
          : status === 500
            ? "服务暂不可用，请重试"
            : "请检查数据类型、范围和必填项",
    });
  };
  api.use(errors);
  return api;
}
