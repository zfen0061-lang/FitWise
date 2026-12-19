import { test, expect } from "@playwright/test";
import { app } from "../src/app.ts";
import { database, type DB } from "../src/db.ts";
import { once } from "node:events";
import type { Server } from "node:http";
let db: DB, server: Server;
test.beforeAll(async () => {
  db = await database();
  server = app(db).listen(0, "127.0.0.1");
  await once(server, "listening");
});
test.afterAll(async () => {
  server.close();
  await db.close();
});
test("visitor → resume → report → membership → delete", async ({
  page,
}, info) => {
  const button = (name: string) => page.getByRole("button", { name }).click();
  const fill = (name: string, value: string) =>
    page.locator("[name=" + name + "]").fill(value);
  const snap = async (name: string) => {
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.screenshot({
      path: info.outputPath(name + ".png"),
      fullPage: true,
    });
  };
  await page.goto(
    "http://127.0.0.1:" + (server.address() as { port: number }).port,
  );
  await page.getByText("减轻体重").waitFor();
  await snap("start");
  await page.getByText("减轻体重").click();
  await button("下一步");
  await page.getByText("女性").waitFor();
  await page.reload();
  await page.getByText("女性").click();
  await fill("age", "30");
  await button("下一步");
  await fill("height", "165");
  await fill("weight", "65");
  await fill("target", "70");
  await button("下一步");
  await expect(page.getByRole("alert")).toContainText("低于");
  await fill("target", "60");
  await expect(page.locator("#error")).toBeEmpty();
  await snap("fields");
  await button("下一步");
  await page.getByText("每周 3–5 天").click();
  await button("查看我的报告");
  await expect(page.locator("body")).not.toContainText("1874");
  await button("模拟支付并解锁");
  await page.getByText("1874 千卡").waitFor();
  await page.reload();
  await page.getByText("1874 千卡").waitFor();
  await snap("report");
  await button("清除测评记录");
  await button("确认删除");
  await expect(page.getByText("减轻体重")).toBeVisible();
});
