const $ = (s) => document.querySelector(s);
const view = $("#screen"),
  statusLine = $("#status"),
  dialog = $("dialog");
let state = { answers: {}, revision: 0 },
  step = 1,
  token = "",
  busy = false;
const goals = { lose: "减轻体重", keep: "维持体重", gain: "增加体重" };
const icons = [
  "M5 6l14 13m-11 0h11V8",
  "M3 9h18M3 15h18",
  "M5 19L19 5M8 5h11v11",
];
function modal(content, action = "知道了", confirm) {
  $("article").innerHTML = content;
  $("dialog button").textContent = action;
  dialog.onclose = () => {
    if (dialog.returnValue === "default") confirm?.();
  };
  dialog.returnValue = "";
  $("dialog button").value = "default";
  dialog.showModal();
}
$("#help").onclick = () =>
  modal(
    "<h2>测评说明</h2><p>约 1 分钟，无需注册。每次点击下一步后自动保存，用同一浏览器可继续填写。清除浏览器数据会失去访问凭证。</p><p>请用虚构数据体验。回答与报告保存在服务器，持有本机测评凭证的人可查看。页面底部可删除记录。</p><p>仅用于产品演示。限定年龄 20–70 岁、身高 140–210 cm、体重 35–200 kg，当前和目标 BMI 均需在 18.5 至不足 35 之间。不适用于孕哺期或需要医疗营养指导的人群。</p><p>BMI = 体重（kg）÷ 身高（m）的平方。热量基于 Mifflin–St Jeor 公式估算。模拟解锁免费。</p>",
  );
function problem(e) {
  $("#error").textContent = e.message;
}
async function run(fn) {
  if (busy) return;
  busy = true;
  $("#error").textContent = "";
  const controls = [
    ...document.querySelectorAll("section button,section input,#delete"),
  ];
  controls.forEach((c) => (c.disabled = true));
  const old = statusLine.innerHTML;
  statusLine.textContent = "正在同步…";
  try {
    await fn();
  } catch (e) {
    statusLine.innerHTML = old;
    problem(e);
  } finally {
    busy = false;
    controls.forEach((c) => (c.disabled = false));
  }
}
async function api(url, method = "GET", body) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw Error("连接失败，输入已保留。请检查网络后重试。");
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    localStorage.removeItem("fitwise");
    token = "";
    throw Error("凭证失效，请刷新页面重新开始");
  }
  if (!response.ok) throw Error(data.error || "暂时无法处理，请稍后重试");
  return data;
}
$("#delete").onclick = () => {
  if (!token) {
    location.reload();
    return;
  }
  modal(
    '<h2>删除本次测评？</h2><p>将永久删除回答、报告和模拟会员状态，无法恢复。</p><button id="cancel">取消，保留记录</button>',
    "确认删除",
    () =>
      run(async () => {
        await api("/assessment", "DELETE");
        localStorage.removeItem("fitwise");
        location.reload();
      }),
  );
  $("#cancel").onclick = () => dialog.close("cancel");
  $("#cancel").focus();
};
function option(key, v, title, desc = "", n = -1) {
  const icon =
    n < 0
      ? ""
      : '<span class="icon"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="' +
        icons[n] +
        '"/></svg></span>';
  return (
    "<label>" +
    icon +
    "<b>" +
    title +
    "<small>" +
    desc +
    '</small></b><input required type="radio" name="' +
    key +
    '" value="' +
    v +
    '" ' +
    (state.answers[key] === v ? "checked" : "") +
    "></label>"
  );
}
function number(k, title, min, max, unit, increment = 1) {
  return (
    "<label><b>" +
    title +
    '</b><input type="number" inputmode="' +
    (increment === 1 ? "numeric" : "decimal") +
    '" required min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    increment +
    '" name="' +
    k +
    '" placeholder="' +
    min +
    "–" +
    max +
    '" value="' +
    (state.answers[k] ?? "") +
    '">' +
    unit +
    "</label>"
  );
}
function render(n) {
  step = n;
  const a = state.answers;
  const [title, hint, inputs] = [
    [
      "你想实现什么目标？",
      "选择最符合你当下想法的一项。",
      Object.entries(goals)
        .map(([v, t], i) =>
          option(
            "goal",
            v,
            t,
            ["循序渐进地减重", "保持现在的体重", "逐步提升体重"][i],
            i,
          ),
        )
        .join(""),
    ],
    [
      "先了解一下你",
      "年龄和生理性别用于估算静息能量消耗。",
      option("sex", "f", "女性") +
        option("sex", "m", "男性") +
        number("age", "年龄", 20, 70, "岁"),
    ],
    [
      "你的身体数据",
      "身高填整数，体重可保留一位小数。" +
        (a.goal === "keep"
          ? "目标将与当前体重一致。"
          : a.goal === "gain"
            ? "目标体重要高于当前体重。"
            : "目标体重要低于当前体重。"),
      number("height", "身高", 140, 210, "cm") +
        number("weight", "当前体重", 35, 200, "kg", 0.1) +
        (a.goal === "keep"
          ? ""
          : number("target", "目标体重", 35, 200, "kg", 0.1)),
    ],
    [
      "平时一周运动几天？",
      "回想最近一个月，选择最常见的情况。",
      option("activity", "low", "几乎不运动") +
        option("activity", "light", "每周 1–2 天") +
        option("activity", "medium", "每周 3–5 天") +
        option("activity", "high", "每周 6–7 天"),
    ],
  ][n - 1];
  statusLine.innerHTML =
    "<b>0" +
    n +
    " / 04</b><span>" +
    (state.revision ? "✓ 已保存上次提交" : "约 1 分钟 · 无需注册") +
    "</span>";
  view.innerHTML =
    '<div class="track">' +
    [1, 2, 3, 4]
      .map((i) => '<i class="' + (i <= n ? "on" : "") + '"></i>')
      .join("") +
    '</div><h2 tabindex="-1">' +
    title +
    '</h2><p class="hint">' +
    hint +
    "</p><form>" +
    inputs +
    '<div class="actions">' +
    (n > 1 ? '<button type="button" id="back">← 上一步</button>' : "") +
    '<button class="primary">' +
    (n === 4 ? "查看我的报告" : "下一步") +
    "　→</button></div></form>";
  $("#error").textContent = "";
  if (n > 1) $("#back").onclick = () => render(n - 1);
  $("#screen form").onsubmit = (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    for (const key in data)
      if (["age", "weight", "height", "target"].includes(key))
        data[key] = Number(data[key]);
    if (n === 3 && a.goal === "keep") data.target = data.weight;
    run(async () => {
      if (!token) {
        const session = await api("/sessions", "POST");
        localStorage.setItem("fitwise", session.sessionId);
        token = session.sessionId;
      }
      state = await api("/assessment", "PUT", {
        step: n,
        revision: state.revision,
        data,
      });
      if (n === 4) await report();
      else render(n + 1);
    });
  };
  if (state.revision) $("section h2").focus({ preventScroll: true });
}
async function report() {
  const { report: r, subscription_status } = await api("/report");
  const a = state.answers,
    paid = subscription_status === "active";
  statusLine.innerHTML =
    "<b>✓ 测评完成</b><span>" + (paid ? "完整报告" : "基础报告") + "</span>";
  view.innerHTML =
    '<h2 tabindex="-1">你的体重目标报告</h2><p class="hint">' +
    goals[a.goal] +
    "　·　" +
    a.weight +
    " kg → " +
    a.target +
    ' kg</p><div class="panel">当前身体质量指数（BMI）<b>' +
    r.bmi.toFixed(1) +
    "</b><small>BMI 只反映身高和体重的关系，不能衡量体脂。</small></div>" +
    (paid
      ? '<div class="metric">每日参考摄入<b>' +
        r.kcal +
        ' 千卡</b></div><div class="metric">预计达成<b>' +
        (r.weeks ? r.date : "已在目标体重") +
        '</b></div><p class="hint">静息消耗约 ' +
        r.resting +
        " 千卡，乘以活动系数 " +
        r.factor +
        (r.weeks
          ? (a.goal === "lose" ? " 后减去" : " 后加上") +
            " 250 千卡。按每周变化 0.25 kg 估算，约需 " +
            r.weeks +
            " 周。"
          : "。") +
        "这是模拟值，不是饮食处方或达成承诺。</p>"
      : '<h3>完整报告包含什么？</h3><p>每日参考摄入量、预计达成日期和计算依据。</p><button class="primary" id="unlock">模拟支付并解锁</button><small>仅演示会员流程，不扣款，不自动续费。</small>') +
    '<button id="edit">← 修改测评答案</button>';
  $("#edit").onclick = () => render(1);
  if (!paid)
    $("#unlock").onclick = () =>
      run(async () => {
        await api("/pay", "POST");
        await report();
      });
  $("section h2").focus({ preventScroll: true });
}
view.innerHTML = '<button class="primary" id="retry">重新加载</button>';
$("#retry").onclick = () => location.reload();
run(async () => {
  token = localStorage.getItem("fitwise") || "";
  if (token) state = await api("/assessment");
  const a = state.answers;
  if (state.complete) await report();
  else render(!a.goal ? 1 : !a.age ? 2 : !a.target ? 3 : 4);
});
view.addEventListener("input", () => {
  if (!busy) document.querySelector("#error").textContent = "";
});
