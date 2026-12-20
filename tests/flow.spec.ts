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
  await page.locator("#start").waitFor();
  await snap("start");
  await button("定制我的计划");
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
  await button("下一步");
  await page.getByText("植物性饮食").click();
  await button("生成我的计划");
  await page.getByText("今天的安排").waitFor();
  await snap("today");
  await page.locator("#swapnoon").click();
  await page.locator("#timer").click();
  await button("暂停");
  await button("继续");
  await button("完成并打卡");
  await page.getByText("1 / 5").waitFor();
  await page.reload();
  await page.getByText("1 / 5").waitFor();
  await button("记录体重");
  await fill("kg", "64.8");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByText("今天 64.8 kg").waitFor();
  await page.locator("#tab2").click();
  await page.getByText("20% 完成").waitFor();
  await button("记录体重");
  const yesterday = new Date(Date.now() - 16 * 3600000)
    .toISOString()
    .slice(0, 10);
  await fill("date", yesterday);
  await fill("kg", "65.2");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByRole("img", { name: "体重变化折线图" }).waitFor();
  await snap("progress");
  await page.locator("#tab3").click();
  await expect(page.locator("body")).not.toContainText("1874");
  await button("模拟支付并解锁");
  await page.getByText("1874 千卡").waitFor();
  await page.reload();
  await page.locator("#tab3").click();
  await page.getByText("1874 千卡").waitFor();
  await snap("report");
  await page.locator("#tab1").click();
  await expect(page.locator(".strip button")).toHaveCount(7);
  await page.locator("#day2").click();
  await snap("week");
  await button("清除测评记录");
  await button("确认删除");
  await page.locator("#start").waitFor();
});
test("family and sample visitors", async ({ page }) => {
  await page.goto(
    "http://127.0.0.1:" + (server.address() as { port: number }).port,
  );
  await page.locator("#kids").click();
  await page.locator("#kid0").click();
  await page.getByText("完成 1 / 7", { exact: false }).waitFor();
  await page.locator("#leave").click();
  await page.locator("#sample").click();
  await page.getByText("今天的安排").waitFor();
  await page.locator("#settings").click();
  await page.getByText("户外", { exact: true }).click();
  await page.getByText("10 分钟", { exact: true }).first().click();
  await page.getByRole("button", { name: "生成我的计划" }).click();
  await page.getByText(/户外 · 学校/).waitFor();
});
