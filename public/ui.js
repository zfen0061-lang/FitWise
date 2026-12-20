const $ = (s) => document.querySelector(s),
  main = $("main"),
  nav = $("nav"),
  dialog = $("dialog");
const goals = { lose: "减轻体重", keep: "维持体重", gain: "增加体重" };
const activity = {
  low: "几乎不运动",
  light: "每周 1–2 天",
  medium: "每周 3–5 天",
  high: "每周 6–7 天",
};
const titles = {
  am: "早餐",
  noon: "午餐",
  pm: "晚餐",
  move: "运动",
  habit: "习惯",
};
const options = {
  minutes: [
    "一天能留出多久？",
    { 10: "10 分钟", 20: "20 分钟", 30: "30 分钟", 45: "45 分钟" },
  ],
  place: ["运动地点", { home: "家里 / 宿舍", out: "户外", gym: "健身房" }],
  gear: ["器材", { none: "不带器材", band: "有弹力带" }],
  routine: ["日常节奏", { desk: "久坐学习或办公", moving: "经常走动" }],
  food: [
    "通常怎么吃？",
    { canteen: "学校 / 公司食堂", cook: "在家做饭", order: "点外卖" },
  ],
  diet: ["食材偏好", { all: "荤素搭配", plant: "植物性饮食" }],
};
const example = {
  goal: "lose",
  sex: "f",
  age: 30,
  height: 165,
  weight: 65,
  target: 60,
  activity: "medium",
};
const defaults = {
  minutes: 20,
  place: "home",
  gear: "none",
  routine: "desk",
  food: "canteen",
  diet: "all",
};
let token = localStorage.getItem("fitwise"),
  state = { answers: {}, revision: 0 },
  plan,
  result,
  day,
  tab = "今日",
  busy = false;
const button = (id, t, cls = "") =>
  '<button type="button" id="' +
  id +
  '" class="' +
  cls +
  '">' +
  t +
  "</button>";
const bind = (id, fn) => {
  const el = $("#" + id);
  if (el) el.onclick = fn;
};
const error = () => '<p role="alert" id="error"></p>';
const stamp = (s) => s.slice(5).replace("-", "/");
const shift = (d, n) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
function modal(title, html, action = "知道了", fn) {
  dialog.innerHTML =
    "<h2>" +
    title +
    "</h2>" +
    html +
    '<div class="actions">' +
    (fn ? button("cancel", "取消") : "") +
    button("accept", action, "primary") +
    "</div>";
  bind("cancel", () => dialog.close());
  bind("accept", () => {
    dialog.close();
    fn?.();
  });
  dialog.showModal();
}
function show(html, top = true) {
  main.innerHTML = html + error();
  if (top) window.scrollTo(0, 0);
  $("#delete").hidden = !token && !localStorage.getItem("family");
}
async function run(f) {
  if (busy) return;
  busy = true;
  if ($("#error")) $("#error").textContent = "";
  const t = setTimeout(() => ($("#msg").textContent = "正在同步…"), 300);
  const slow = setTimeout(
    () => ($("#msg").textContent = "服务正在连接，请稍等，无需重复点击…"),
    3500,
  );
  main.inert = nav.inert = true;
  try {
    await f();
  } catch (e) {
    if (!$("#error")) show(button("retry", "重新加载"));
    if (e.status === 401) {
      localStorage.removeItem("fitwise");
      token = null;
    }
    $("#error").textContent = e.message;
    if ([401, 409].includes(e.status) || !main.querySelector("button"))
      $("#error").appendChild(
        Object.assign(document.createElement("button"), {
          textContent: "刷新",
          onclick: () => location.reload(),
        }),
      );
    $("#error").scrollIntoView({ block: "nearest" });
  } finally {
    clearTimeout(t);
    clearTimeout(slow);
    $("#msg").textContent = "";
    busy = main.inert = nav.inert = false;
  }
}
async function api(path, method = "GET", body) {
  let r;
  try {
    r = await fetch(path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(85000),
    });
  } catch {
    throw Error("网络未连接，已保留输入，请稍后重试。");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(Error(data.error || "服务暂不可用，请稍后重试"), {
      status: r.status,
    });
  return data;
}
bind("help", () =>
  modal(
    "使用说明",
    "<p>成人测评每次提交都会保存。同一浏览器自动恢复，请勿在公用设备保留记录。回答、打卡和体重存储于服务器，浏览器保存访问凭证。清除缓存后无法找回，请先在页底删除记录。</p><p>适用范围为 18–70 岁、130–250 cm、30–200 kg。18–19 岁和超出模型范围的用户可免费使用习惯计划。儿童请使用亲子入口。</p><p>餐单是搭配示例，不计算份量或过敏原。请自行核对食材。只做熟悉且舒适的动作，不适立即停止。孕哺期或需要专业指导的人群请咨询专业人士。</p>",
  ),
);
bind("delete", () => {
  if (!busy)
    modal(
      "清除测评记录？",
      "<p>回答、打卡、体重、模拟会员与本机亲子记录都将永久删除。</p>",
      "确认删除",
      () =>
        run(async () => {
          if (token) await api("/assessment", "DELETE");
          for (const k of ["fitwise", "family", "sample"])
            localStorage.removeItem(k);
          location.reload();
        }),
    );
});
bind("brand", () => {
  if (!busy) location.reload();
});
function home() {
  nav.innerHTML = button("kids", "亲子活动");
  bind("kids", family);
  show(
    '<div class="hero"><div class="lead"><div class="eyebrow">●　你的 7 天生活计划</div><h1>今天吃什么，<br>怎么<span>动起来？</span></h1><p>告诉我们你在哪吃饭、能抽出几分钟。<br>每天三餐和运动，按你的生活来安排。</p><div class="actions">' +
      button("start", "定制我的计划　↗", "primary") +
      button("sample", "先看示例计划 →") +
      '</div><small>约 1 分钟 · 无需注册 · 可随时继续</small></div><div class="art"><img src="/bowl.svg" alt="蔬菜、三文鱼和鸡蛋组成的餐盘"><div class="sticker">✓　午餐　<span>荤素搭配</span></div><div class="sticker second">↗　运动　<span>20 分钟</span></div></div></div><div class="features"><div><i>01</i><b>一周怎么吃</b><p>食堂、外卖、自己做，不合口味随时换。</p></div><div><i>02</i><b>今天怎么动</b><p>按场地、器材和时间安排，忙时也能调整。</p></div><div><i>03</i><b>坚持得怎么样</b><p>每日打卡，查看完成率和体重变化。</p></div></div>',
  );
  bind("start", () => quiz(1));
  bind("sample", () =>
    run(async () => {
      localStorage.setItem("sample", "1");
      for (const [i, keys] of [
        ["goal"],
        ["sex", "age"],
        ["height", "weight", "target"],
        ["activity"],
      ].entries())
        await save(i + 1, Object.fromEntries(keys.map((k) => [k, example[k]])));
      plan = await api("/plan", "PUT", defaults);
      await load();
    }),
  );
}
function field(key, title, min, max, unit, v, step = 1) {
  return (
    '<label class="field"><b>' +
    title +
    '</b><input type="number" name="' +
    key +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" required inputmode="' +
    (step === 1 ? "numeric" : "decimal") +
    '" placeholder="' +
    min +
    "–" +
    max +
    '" value="' +
    (v ?? "") +
    '">' +
    unit +
    "</label>"
  );
}
function choices(key, list, val) {
  return (
    '<div class="choices">' +
    Object.entries(list)
      .map(
        ([v, t]) =>
          '<label><input type="radio" name="' +
          key +
          '" required value="' +
          v +
          '" ' +
          (String(val) === v ? "checked" : "") +
          "><span>" +
          t +
          "</span></label>",
      )
      .join("") +
    "</div>"
  );
}
async function save(step, data) {
  if (!token) {
    const s = await api("/sessions", "POST");
    localStorage.setItem("fitwise", s.sessionId);
    token = s.sessionId;
  }
  state = await api("/assessment", "PUT", {
    step,
    revision: state.revision,
    data,
  });
}
function quiz(n) {
  nav.innerHTML = "";
  const a = state.answers;
  const s = plan?.settings || defaults;
  const [title, desc, body] = [
    [
      "你想实现什么目标？",
      "目标影响运动安排和能量估算。",
      choices("goal", goals, a.goal),
    ],
    [
      "先了解一下你",
      "年龄和生理性别用于估算静息消耗。18–19 岁只提供习惯计划。",
      field("age", "年龄", 1, 70, "岁", a.age) +
        choices("sex", { f: "女性", m: "男性" }, a.sex),
    ],
    [
      "填写身体数据",
      "身高填整数，体重可保留一位小数。" +
        (a.goal === "keep" ? "目标体重自动沿用当前值。" : ""),
      field("height", "身高", 130, 250, "cm", a.height) +
        field("weight", "当前体重", 30, 200, "kg", a.weight, 0.1) +
        (a.goal === "keep"
          ? ""
          : field("target", "目标体重", 30, 200, "kg", a.target, 0.1)),
    ],
    [
      "通常每周运动几天？",
      "回想最近一个月。运动频率决定活动日和恢复日的分配。",
      choices("activity", activity, a.activity),
    ],
    [
      "让计划适合你的生活",
      "已预选一组常用配置，按实际情况调整。修改后会保留已有打卡。",
      Object.entries(options)
        .map(([k, [t, list]]) => "<h4>" + t + "</h4>" + choices(k, list, s[k]))
        .join(""),
    ],
  ][n - 1];
  show(
    '<div class="quiz"><aside><div class="eyebrow">制定计划　/　0' +
      n +
      " OF 05</div><h2>" +
      title +
      "</h2><p>" +
      desc +
      '</p><progress max="5" value="' +
      n +
      '"></progress><p><small>' +
      (state.revision
        ? "✓ 上次提交已保存"
        : "使用虚构数据体验，提交后自动保存") +
      '</small></p></aside><form class="card">' +
      body +
      '<div class="actions">' +
      button("back", "← 上一步") +
      '<button class="primary">' +
      (n === 5 ? "生成我的计划" : "下一步 →") +
      "</button></div>" +
      (n < 3 ? button("kids", "未满 18 岁？进入亲子活动 →") : "") +
      (plan?.settings && state.complete
        ? button("return", "返回已保存的计划")
        : "") +
      "</form></div>",
  );
  bind("kids", family);
  bind("back", () =>
    n === 1 ? (state.complete ? run(load) : home()) : quiz(n - 1),
  );
  bind("return", () => run(load));
  const form = $("form");
  form.oninput = () => {
    $("#error").textContent = "";
    if (n === 2) {
      const kid = form.age.value && +form.age.value < 18;
      form.querySelectorAll("[name=sex]").forEach((x) => (x.required = !kid));
      form.querySelector(".primary").textContent = kid
        ? "进入亲子活动"
        : "下一步 →";
    }
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    for (const k of ["height", "age", "target", "weight", "minutes"])
      if (k in data) data[k] = +data[k];
    if (n === 2 && data.age < 18) return family();
    if (n === 3 && a.goal === "keep") data.target = data.weight;
    run(async () => {
      if (n === 5) {
        plan = await api("/plan", "PUT", data);
        return load();
      }
      await save(n, data);
      quiz(n + 1);
    });
  };
}
function family() {
  nav.innerHTML = "";

  const tasks = [
    "散步找三种颜色",
    "跟着音乐跳舞",
    "一起玩软球传接",
    "模仿小动物走路",
    "找不同形状的树叶",
    "轮流带领对方做动作",
    "再玩一次最喜欢的游戏",
  ];
  const done = JSON.parse(localStorage.getItem("family") || "[]");
  show(
    '<div class="card center"><div class="eyebrow">亲子活动 · 仅保存在本机</div><h2>和家人一起玩</h2><p>根据年龄和能力选喜欢的游戏，不需要填写身体数据。请在家长陪伴下进行。</p><h3>已完成 ' +
      done.length +
      " / 7 个游戏</h3>" +
      tasks
        .map((t, i) =>
          button("kid" + i, (done.includes(i) ? "✓　" : "○　") + t, "line"),
        )
        .join("") +
      button("leave", "返回成人版") +
      "</div>",
    false,
  );
  bind("leave", () => location.reload());
  tasks.forEach((_, i) =>
    bind("kid" + i, () => {
      localStorage.setItem(
        "family",
        JSON.stringify(
          done.includes(i) ? done.filter((k) => k !== i) : [...done, i],
        ),
      );
      family();
    }),
  );
}

async function load() {
  const [p, r, st] = await Promise.all([
    api("/plan"),
    api("/report"),
    api("/assessment"),
  ]);
  plan = p;
  result = r;
  state = st;
  day = plan.today;
  if (!p.settings) return quiz(5);
  dashboard();
}
const logged = (d) => plan.logs.find((x) => x.day === d);
const count = (d) =>
  Object.keys(titles).filter((k) => logged(d)?.flags[k]).length;
const unlocked = () =>
  result.subscription_status === "active" || result.report.mode === "habits";
function dashboard(top = true) {
  const tabs = ["今日", "七天计划", "进展", "测评报告"];
  nav.innerHTML = tabs
    .map((t, i) => button("tab" + i, t, t === tab ? "selected" : ""))
    .join("");
  tabs.forEach((t, i) =>
    bind("tab" + i, () => {
      tab = t;
      day = plan.today;
      dashboard();
    }),
  );
  const sample = localStorage.getItem("sample");
  const heading = tab === "今日" ? "今天的安排" : tab;
  const body =
    tab === "测评报告" ? report() : tab === "进展" ? progress() : agenda();
  show(
    (sample
      ? '<div class="notice">示例 · 30 岁，65 kg → 60 kg　' +
        button("new", "换成我的资料 →") +
        "</div>"
      : "") +
      '<div class="row heading"><h2>' +
      heading +
      "</h2>" +
      button("settings", "调整计划　↗", "pill") +
      "</div>" +
      body,
    top,
  );
  bind("new", () =>
    modal(
      "开始自己的计划？",
      "<p>清除这份示例的回答、打卡和模拟会员，重新填写你的计划。</p>",
      "开始定制",
      () =>
        run(async () => {
          await api("/assessment", "DELETE");
          localStorage.removeItem("fitwise");
          localStorage.removeItem("sample");
          location.reload();
        }),
    ),
  );
  bind("settings", () => quiz(5));
  bind("edit", () => quiz(1));
  bind("openReport", () => {
    tab = "测评报告";
    dashboard();
  });
  bind("unlock", () =>
    run(async () => {
      await api("/pay", "POST");
      await load();
    }),
  );
  bind("weightBtn", weightForm);
  bind("timer", timer);
  if ($("#compare")) {
    const select = $("#compare");
    select.onchange = () => {
      const r = result.report,
        factor = [1.2, 1.375, 1.55, 1.725][+select.value];
      const delta =
        Math.round(r.resting * factor) - Math.round(r.resting * r.factor);
      $("#diff").textContent =
        "活动系数 " +
        r.factor +
        " → " +
        factor +
        "，估算每日总消耗" +
        (delta
          ? "约" + (delta > 0 ? "增加" : "减少") + Math.abs(delta) + " 千卡。"
          : "没有变化。");
    };
    select.onchange();
  }
  plan.days.forEach((d, i) =>
    bind("day" + i, () => {
      day = d.day;
      dashboard(false);
    }),
  );
  for (const k in titles) {
    bind("tick" + k, () => log({ item: k, done: !logged(day)?.flags[k] }));
    bind("swap" + k, () =>
      log({
        swap: k,
        choice:
          ((logged(day)?.flags["swap_" + k] || 0) + 1) % (k === "move" ? 6 : 7),
      }),
    );
  }
}
function log(change, date = day) {
  run(async () => {
    plan = await api("/journal", "PUT", { day: date, change });
    if (!plan.days.some((d) => d.day === day)) day = plan.today;
    dashboard(false);
  });
}
function pay() {
  return (
    '<div class="card pay"><h3>展开完整 7 天计划</h3><p>查看全周餐单、运动与恢复日、能量估算和目标时间。今天的打卡与进展记录始终免费。</p>' +
    button("unlock", "模拟支付并解锁", "primary") +
    "<small>演示专用，不扣款、不自动续费。</small></div>"
  );
}
function agenda() {
  const a = state.answers,
    p = plan.settings,
    week = tab === "七天计划",
    d = plan.days.find((x) => x.day === day),
    today = day === plan.today;
  const done = count(day);
  const dates =
    week && unlocked()
      ? '<div class="strip">' +
        plan.days
          .map((v, i) =>
            button(
              "day" + i,
              "<b>" +
                (v.day === plan.today
                  ? "今天"
                  : "周" + "日一二三四五六"[new Date(v.day).getUTCDay()]) +
                "</b>" +
                stamp(v.day),
              v.day === day ? "selected" : "",
            ),
          )
          .join("") +
        "</div>"
      : "";
  const task = (k) => {
    const checked = logged(day)?.flags[k],
      item = d[k];
    const swap =
      k !== "habit" && !(k === "move" && item.title.includes("恢复"));
    return (
      '<div class="task ' +
      (checked ? "checked" : "") +
      '">' +
      (today
        ? button(
            "tick" + k,
            '<span class="sr">' +
              (checked ? "撤销" : "完成") +
              titles[k] +
              "</span>" +
              (checked ? "✓" : ""),
            "tick",
          )
        : "") +
      "<div><small>" +
      titles[k] +
      (item.mins ? "　·　" + item.mins + " 分钟" : "") +
      (!today && checked ? "　✓ 已完成" : "") +
      "</small><b>" +
      item.title +
      "</b>" +
      (k === "move" || k === "habit" ? "<p>" + item.detail + "</p>" : "") +
      (today && k === "move" && !checked
        ? button("timer", "▷ 开始计时", "pill")
        : "") +
      "</div>" +
      (today && swap ? button("swap" + k, "换一个", "swap") : "") +
      "</div>"
    );
  };
  return (
    dates +
    '<div class="grid agenda"><div><div class="summary"><div class="row"><b>' +
    stamp(day) +
    "　" +
    (today ? "今日进度" : day > plan.today ? "计划预览" : "历史打卡") +
    "</b><strong>" +
    done +
    ' / 5</strong></div><progress max="5" value="' +
    done +
    '"></progress><h2>' +
    (done === 5 ? "五项完成！" : goals[a.goal]) +
    "</h2><p>" +
    [
      options.place[1][p.place],
      options.food[1][p.food],
      options.diet[1][p.diet],
    ].join(" · ") +
    "</p>" +
    button("openReport", "查看测评报告 →") +
    "</div>" +
    (week && !unlocked()
      ? pay()
      : '<div class="card weight"><h3>体重记录</h3><p>' +
        (logged(plan.today)?.weight
          ? "今天 " + logged(plan.today).weight + " kg"
          : "尚未记录今天的体重") +
        "</p>" +
        button("weightBtn", "记录体重 ＋", "pill") +
        "</div>") +
    '</div><div><div class="card"><h3>运动与习惯</h3>' +
    task("move") +
    task("habit") +
    '</div><div class="card"><h3>三餐搭配</h3>' +
    task("am") +
    task("noon") +
    task("pm") +
    '<p class="foodtip">' +
    d.am.detail +
    "</p><small>搭配示例，不限定份量。请留意过敏原。</small></div></div></div>"
  );
}
function weightForm() {
  dialog.innerHTML =
    '<form><h2>记录体重</h2><p>可补记最近 30 天。相同日期会更新原值。</p><input type="date" name="date" required max="' +
    plan.today +
    '" min="' +
    shift(plan.today, -29) +
    '" value="' +
    plan.today +
    '">' +
    field("kg", "体重", 30, 200, "kg", logged(plan.today)?.weight, 0.1) +
    '<div class="actions">' +
    button("cancel", "取消") +
    button("erase", "移除当天值") +
    '<button class="primary">保存</button></div></form>';
  const form = $("dialog form");
  const sync = () => {
    form.kg.value = logged(form.date.value)?.weight ?? "";
    $("#erase").hidden = !form.kg.value;
  };
  form.date.onchange = sync;
  sync();
  bind("cancel", () => dialog.close());
  bind("erase", () => {
    dialog.close();
    log({ weight: null }, form.date.value);
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    dialog.close();
    log({ weight: +form.kg.value }, form.date.value);
  };
  dialog.showModal();
}
function progress() {
  const date = plan.today;
  let streak = 0;
  for (let i = count(date) ? 0 : 1; i < 30 && count(shift(date, -i)); i++)
    streak++;
  const week = Array.from({ length: 7 }, (_, i) => shift(date, i - 6));
  const tracked = week.filter((d) => d >= plan.start);
  const pct = Math.round(
    (tracked.reduce((n, d) => n + count(d), 0) /
      Math.max(1, tracked.length * 5)) *
      100,
  );
  const weights = plan.logs.filter((l) => l.weight);
  const latest = weights.at(-1);
  const a = state.answers;
  const diff = latest ? +(latest.weight - a.weight).toFixed(1) : 0;
  const values = weights.map((l) => l.weight),
    min = Math.min(...values),
    max = Math.max(...values);
  const plot = weights.map((l) => [
    18 +
      ((Date.parse(l.day) - Date.parse(weights[0].day)) /
        86400000 /
        Math.max(
          1,
          (Date.parse(latest.day) - Date.parse(weights[0].day)) / 86400000,
        )) *
        364,
    110 - ((l.weight - min) / Math.max(max - min, 0.1)) * 85,
  ]);
  const missed = Object.keys(titles).sort(
    (a, b) =>
      tracked.filter((d) => logged(d)?.flags[a]).length -
      tracked.filter((d) => logged(d)?.flags[b]).length,
  )[0];
  return (
    '<div class="grid"><div class="card"><h3>近 7 天复盘</h3><h2>' +
    pct +
    "% 完成</h2><p>连续打卡 " +
    streak +
    ' 天 · 最近 30 天内每天至少一项</p><div class="bars">' +
    week
      .map(
        (d) =>
          '<div><progress max="5" value="' +
          count(d) +
          '"></progress>' +
          stamp(d) +
          "</div>",
      )
      .join("") +
    "</div><p>按计划开始后每天 5 项统计。</p><b>" +
    (pct === 100
      ? "本周任务全部完成，保持自己的节奏。"
      : pct === 0
        ? "先完成一项，再回来看看。"
        : "下次可以优先安排" + titles[missed] + "，这是近期打卡较少的一项。") +
    '</b></div><div class="card"><div class="row"><h3>30 天体重变化</h3>' +
    button("weightBtn", "记录体重 ＋", "pill") +
    "</div><h2>" +
    (latest ? latest.weight + " kg" : "还没有记录") +
    "</h2><p>测评起点 " +
    a.weight +
    " kg" +
    (latest
      ? "　·　较起点 " + (diff > 0 ? "+" : "") + diff + " kg"
      : "，从今天开始记录。") +
    "</p>" +
    (plot.length > 1
      ? '<svg viewBox="0 0 400 132" role="img" aria-label="体重变化折线图"><polyline fill="none" stroke="#248153" stroke-width="3" points="' +
        plot.join(" ") +
        '"/>' +
        plot
          .map(
            ([x, y], i) =>
              '<circle fill="#134936" cx="' +
              x +
              '" cy="' +
              y +
              '" r="4"><title>' +
              weights[i].weight +
              " kg</title></circle>",
          )
          .join("") +
        "</svg>"
      : "<p>记录两个不同日期后显示趋势。</p>") +
    weights
      .slice()
      .reverse()
      .map(
        (w) =>
          '<div class="row metric">' +
          w.day +
          "<b>" +
          w.weight +
          " kg</b></div>",
      )
      .join("") +
    "</div></div>"
  );
}
function report() {
  const a = state.answers,
    r = result.report;
  const keys = Object.keys(activity),
    index = keys.indexOf(a.activity);
  const summary =
    '<div class="summary"><b>' +
    goals[a.goal] +
    "</b><h2>" +
    a.weight +
    " → " +
    a.target +
    " kg</h2><p>" +
    a.age +
    " 岁 · " +
    a.height +
    " cm · " +
    activity[a.activity] +
    "</p>" +
    button("edit", "修改测评答案 →") +
    "</div>";
  const bmi =
    a.age < 20
      ? ""
      : '<div class="card"><h3>身体质量指数　' +
        r.bmi.toFixed(1) +
        "</h3><p>BMI 由身高和体重计算，不能直接衡量体脂。运动天数和年龄不改变这个比值。</p></div>";
  const limited =
    '<div class="card"><h3>专注日常习惯</h3><p>' +
    (a.age < 20
      ? "18–19 岁需要结合年龄和性别理解 BMI。"
      : "这组数据超出了热量模型适用范围。请核对单位，必要时请专业人士评估。") +
    "当前不推算热量或目标日期，可免费查看全周安排。</p></div>";
  const body =
    r.mode === "habits"
      ? limited
      : !unlocked()
        ? pay()
        : '<div class="card"><h3>每日摄入参考</h3><h2>' +
          r.kcal +
          " 千卡</h2><p>静息消耗约 " +
          r.resting +
          " 千卡 × 活动系数 " +
          r.factor +
          { lose: " − 250", gain: " + 250", keep: "" }[a.goal] +
          '，按未取整值计算。仅为演示估算，不能作为饮食处方。</p><div class="metric row">预计达成<b>' +
          (r.weeks ? r.date : "已在目标体重") +
          "</b></div><p>" +
          (r.weeks
            ? "按每周变化 0.25 kg 推算，约需 " +
              r.weeks +
              " 周。时间仅取决于目标差值，不代表实际速度。"
            : "维持目标不设期限。") +
          '</p></div><div class="card"><h3>换个运动频率会怎样？</h3><select aria-label="对比运动频率" id="compare">' +
          keys
            .map(
              (k, i) =>
                '<option value="' +
                i +
                '" ' +
                (i === (index === 3 ? 2 : index + 1) ? "selected" : "") +
                ">" +
                activity[k] +
                (i === index ? "（当前）" : "") +
                "</option>",
            )
            .join("") +
          '</select><p id="diff" aria-live="polite"></p><small>模型中，年龄每增加一岁，其他输入不变时静息消耗估算减少 5 千卡。运动天数仅粗略代表活动量。此对比不更改计划。</small></div>';
  return (
    '<div class="grid"><div>' +
    summary +
    bmi +
    "</div><div>" +
    body +
    "</div></div>"
  );
}
async function init() {
  if (!token) {
    localStorage.removeItem("sample");
    return home();
  }
  state = await api("/assessment");
  const a = state.answers;
  if (state.complete) return load();
  quiz(!a.goal ? 1 : !a.age ? 2 : !a.target ? 3 : 4);
}
show(button("retry", "重新加载"));
bind("retry", () => location.reload());
run(init);
document.addEventListener("visibilitychange", () => {
  if (
    document.visibilityState === "visible" &&
    !busy &&
    plan?.settings &&
    nav.children.length === 4 &&
    plan.today !== new Date(Date.now() + 28800000).toISOString().slice(0, 10)
  )
    run(load);
});

function timer() {
  const move = plan.days.find((d) => d.day === day).move;
  const seconds = move.mins * 60,
    warm = move.mins <= 10 ? 120 : 300;
  let remaining = seconds * 1000,
    until = Date.now() + remaining,
    paused = false;
  dialog.innerHTML =
    '<div class="workout"><small>今天 · ' +
    move.mins +
    " 分钟</small><h2>" +
    move.title +
    '</h2><h1 id="clock"></h1><b id="phase"></b><p>' +
    move.detail +
    '</p><div class="actions">' +
    button("pause", "暂停", "pill") +
    button("finish", "完成并打卡", "primary") +
    "</div>" +
    button("exit", "结束计时，不打卡") +
    "</div>";
  function update() {
    if (!paused) remaining = Math.max(0, until - Date.now());
    const left = Math.ceil(remaining / 1000);
    $("#clock").textContent =
      String(Math.floor(left / 60)).padStart(2, "0") +
      ":" +
      String(left % 60).padStart(2, "0");
    $("#phase").textContent =
      left === 0
        ? "计时结束"
        : paused
          ? "已暂停"
          : move.title.includes("恢复")
            ? "轻松恢复"
            : left > seconds - warm
              ? "慢走热身"
              : left > warm
                ? "按自己的节奏运动"
                : "逐渐放慢节奏";
    $("#pause").hidden = !left;
  }
  const loop = setInterval(update, 250);
  update();
  dialog.onclose = () => {
    clearInterval(loop);
    dialog.onclose = null;
  };
  bind("pause", () => {
    update();
    paused = !paused;
    until = Date.now() + remaining;
    $("#pause").textContent = paused ? "继续" : "暂停";
    update();
  });
  bind("exit", () => dialog.close());
  bind("finish", () => {
    dialog.close();
    log({ item: "move", done: true });
  });
  dialog.showModal();
}
