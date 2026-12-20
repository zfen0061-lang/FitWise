import { z } from "zod";
import type { Profile } from "./health.ts";

export const preferences = z.strictObject({
  minutes: z.union([
    z.literal(10),
    z.literal(20),
    z.literal(30),
    z.literal(45),
  ]),
  place: z.enum(["home", "out", "gym"]),
  food: z.enum(["cook", "canteen", "order"]),
  diet: z.enum(["all", "plant"]),
  routine: z.enum(["desk", "moving"]),
  gear: z.enum(["none", "band"]),
});
export type Settings = z.infer<typeof preferences>;
export const entry = z.strictObject({
  day: z.iso.date(),
  change: z.union([
    z.strictObject({
      weight: z.number().min(30).max(200).multipleOf(0.1).nullable(),
    }),
    z.strictObject({
      item: z.enum(["move", "am", "noon", "pm", "habit"]),
      done: z.boolean(),
    }),
    z.strictObject({
      swap: z.enum(["am", "noon", "pm", "move"]),
      choice: z.int().min(0).max(6),
    }),
  ]),
});
export function chinaDay(t = Date.now()) {
  return new Date(t + 28800000).toISOString().slice(0, 10);
}
export const shift = (day: string, n: number) =>
  new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
type Log = {
  day: string;
  weight: number | null;
  flags: Record<string, boolean | number>;
};
const breakfasts = [
  "燕麦粥、蓝莓和豆浆",
  "全麦面包、苹果和豆乳",
  "玉米、毛豆和橙子",
  "小米粥、豆腐干和梨",
  "红薯、香蕉和豆浆",
  "全麦馒头、豆花和猕猴桃",
  "杂粮粥、豆干和苹果",
];
const protein = [
  "香菇鸡肉",
  "番茄炒蛋",
  "清蒸鱼",
  "青椒牛肉",
  "虾仁炒蛋",
  "芹菜肉丝",
  "彩椒鸡丁",
];
const beans = [
  "香菇豆腐",
  "番茄鹰嘴豆",
  "青椒豆干",
  "毛豆炒菌菇",
  "家常豆腐",
  "黄豆炖南瓜",
  "彩椒腐竹",
];
const greens = [
  "西兰花",
  "油麦菜",
  "清炒菠菜",
  "蒜蓉生菜",
  "娃娃菜",
  "黄瓜",
  "炒小白菜",
];
const carbs = [
  "杂粮饭",
  "米饭",
  "玉米",
  "荞麦面",
  "糙米饭",
  "红薯",
  "全麦馒头",
];
function dish(s: Settings, index: number, breakfast = false) {
  const i = (index + { canteen: 0, cook: 2, order: 4 }[s.food]) % 7;
  const source = { cook: "在家做", canteen: "食堂选餐", order: "外卖点单" }[
    s.food
  ];
  const dishType =
    s.food === "order"
      ? s.diet === "plant"
        ? [
            "豆腐蔬菜盖饭",
            "素食拌饭",
            "豆干轻食碗",
            "毛豆菌菇饭",
            "素豆花套餐",
            "鹰嘴豆沙拉碗",
            "腐竹蔬菜面",
          ]
        : [
            "香菇鸡肉饭",
            "番茄炒蛋饭",
            "烤鱼套餐",
            "牛肉拌饭",
            "鲜虾轻食碗",
            "芹菜肉丝盖饭",
            "鸡肉荞麦面",
          ]
      : s.diet === "plant"
        ? beans
        : protein;
  const food = breakfast
    ? breakfasts[i]
    : [
        dishType[i],
        greens[(i + 3) % 7],
        ...(s.food === "order" ? [] : [carbs[(i + 1) % 7]]),
      ].join("、");
  const tip = {
    cook: "按家中存货替换同类食材。",
    canteen: "窗口缺菜时，可换成当季蔬菜。",
    order: "找能单选配菜的店，备注酱汁分装。",
  }[s.food];
  return {
    title: food,
    detail:
      source +
      " · " +
      tip +
      (s.diet === "plant" ? " 确认汤底和调料也符合偏好。" : ""),
  };
}
function workout(a: Profile, s: Settings, d: number, choice: number) {
  const sessions = {
    low: [0, 3],
    light: [0, 2, 5],
    medium: [0, 2, 4, 6],
    high: [0, 1, 3, 4, 6],
  }[a.activity];
  const active = sessions.indexOf(d);
  const easy = active < 0;
  const strength =
    !easy &&
    (active + (a.goal === "gain" ? 0 : 1) + choice) %
      (a.goal === "lose" ? 3 : 2) ===
      0;
  const mins = Math.min(
    s.minutes,
    easy ? 10 : a.activity === "low" ? 10 : a.activity === "light" ? 20 : 45,
  );
  const [walk, alternate] = {
    home: ["室内踏步", "跟音乐左右移步"],
    gym: ["跑步机平地走", "固定单车轻骑"],
    out: ["公园散步", "街区轻快走"],
  }[s.place];
  const move = strength
    ? s.gear === "band"
      ? "熟悉的弹力带动作"
      : s.place === "gym"
        ? "熟悉的器械动作"
        : "靠墙俯卧撑与坐站练习"
    : (choice + d) % 2
      ? alternate
      : walk;
  const title = easy ? "轻松恢复 · 放松肩背" : move;
  const warm = mins <= 10 ? 2 : 5;
  return {
    title,
    mins,
    detail: easy
      ? "今天可以休息。想动一动时，轻松走走，放松肩背。"
      : warm +
        " 分钟慢走热身，" +
        (mins - warm * 2) +
        " 分钟" +
        move +
        "，最后 " +
        warm +
        " 分钟放慢节奏。" +
        (strength
          ? "分组做，组间休息计入总时间。"
          : "保持可以轻松说话的速度。"),
  };
}
export function schedule(
  a: Profile,
  s: Settings,
  start: string,
  today: string,
  logs: Log[],
  full: boolean,
) {
  const offset = Math.max(
    0,
    Math.floor((Date.parse(today) - Date.parse(start)) / 86400000),
  );
  const first = shift(today, -(offset % 7));
  return Array.from({ length: full ? 7 : 1 }, (_, i) => {
    const day = full ? shift(first, i) : today;
    const d = full ? i : offset % 7;
    const flags = logs.find((l) => l.day === day)?.flags ?? {};
    const pick = (key: string) => Number(flags["swap_" + key] || 0);
    const seed = d + Math.floor(offset / 7);
    const goal = {
      lose: "记下今天最容易安排活动的时段",
      keep: "记下精力最好的一刻",
      gain: "记下活动后的疲劳感受",
    }[a.goal];
    return {
      day,
      move: workout(a, s, d, pick("move")),
      am: dish(s, seed + pick("am"), true),
      noon: dish(s, seed + pick("noon")),
      pm: dish(s, seed + 3 + pick("pm")),
      habit: {
        title:
          s.routine === "desk"
            ? "午后离开座位活动一下"
            : "忙碌间隙留一点休息时间",
        detail: goal + "，留作周末复盘参考。",
      },
    };
  });
}
