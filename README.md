# FitWise · 体重目标测评与七日行动计划

[在线体验](https://fitwise-assessment.onrender.com/) · [青少年 BMI 说明](https://www.cdc.gov/bmi/child-teen-calculator/)

[![FitWise checks](https://github.com/zfen0061-lang/FitWise/actions/workflows/test.yml/badge.svg)](https://github.com/zfen0061-lang/FitWise/actions/workflows/test.yml)

四步完成测评，第五步设置场地、器材、时间、饮食与日常偏好。也可直接进入示例计划。当天免费换餐、运动计时、打卡并记录体重。模拟解锁本周期 7 天的安排与估算对比。仅供虚构数据演示，不会扣款。

![桌面端首页](docs/home.png)

## 三分钟验收

1. Node.js 24.12+，在根目录执行 `npm ci` 和 `npm start`，打开 http://127.0.0.1:3080 。Windows 也可双击 start.cmd。默认由 PGlite 在 data 目录运行单进程 PostgreSQL。不要同时启动多个本地实例。
2. 点击定制我的计划，选减重，填女性、30 岁。提交后刷新应继续填身高。填 165 cm、65 kg、目标 70 kg，检查错误提示。改为 60 kg，选每周 3–5 天。
3. 确认生活偏好并生成计划，尝试更换午餐、运动计时、打卡和补记体重。切到测评报告。基础报告只展示 BMI 23.9。模拟解锁后应显示 1874 千卡和 20 周。刷新仍然解锁。可修改答案或删除全部记录。
4. 用无痕窗口创建另一份测评，确认会员状态互不影响。查看 [手机报告截图](docs/report.png)。
5. 运行 `node demo.mjs` 或 `node demo.mjs https://你的服务域名`。脚本新建虚构样例，检查免费响应、执行模拟支付、核对会员响应并打印已支付 sessionId。只把这个测试凭证私下交给评审。不要把真实用户凭证放在链接、仓库或截图中。

## 每天怎么用

- 今日提供一项活动、一项习惯和三餐。计时支持暂停和继续，完成后手动打卡。计时本身不跨刷新。换餐会清除该餐打卡。
- 进展按北京时间统计。自计划首日起，最近 7 个自然日每天 5 项。连续天数统计最近 30 天内至少完成一项的连续日期。补录两个日期即可查看体重折线。
- [今日截图](docs/today.png) · [进展截图](docs/progress.png) · [本周截图](docs/week.png)
- 计划由规则与有限菜单组合，按周轮换。餐单不做过敏原过滤或份量计算，与热量估算独立。调整偏好后按新配置重排，原打卡按任务类别保留。未成年人使用独立亲子小游戏，不上传个人数据。
- 参考 [WHO 饮食多样性](https://www.who.int/news-room/fact-sheets/detail/healthy-diet) 和 [身体活动指南](https://iris.who.int/bitstream/handle/10665/336656/9789240015128-eng.pdf)。具体餐单与活动示例由项目自定。

## 测试

Windows 默认使用已安装的 Chrome。Linux/macOS 首次运行先执行 `npx playwright install --with-deps chromium`。然后执行 **npm test**，依次完成类型检查、Node 单元与 HTTP 集成测试、Playwright 桌面及手机测试。截图写入 test-results。GitHub Actions 使用独立 PostgreSQL 16 服务跑接口测试，上传浏览器截图。可在独立测试库设置 TEST_DATABASE_URL，切勿指向生产库。

测试覆盖公式和边界、非法类型、越序和重复提交、并发冲突、恢复、跨用户隔离、支付前后字段、重算与删除。优先验证可能泄露数据或损坏进度的路径。尚未覆盖长时间压测、真实支付及所有移动浏览器内核。模拟支付仅演示状态变更，任何有效且已完成的会话均能主动解锁。

## HTTP API

同源 JSON，除创建会话和健康检查外均使用 `Authorization: Bearer <sessionId>`。错误返回 error 字段。凭证为随机 32 字节，服务端仅存摘要。本机 localStorage 只保留凭证，清除站点缓存后不能找回旧记录。共用设备请先用页面底部的删除操作。

| 方法和路径 | 请求与返回 |
|---|---|
| POST /sessions | 无需请求体，201 返回 sessionId |
| GET /assessment | answers、revision、complete、subscription_status，无报告字段 |
| PUT /assessment | 提交 step、revision 和该步 data，返回最新状态 |
| GET /plan | 当前偏好、北京时间、近 30 天日志、今日任务。会员与 habits 模式可见本周期七天 |
| PUT /plan | 保存生活偏好，示例见下文。旧版会话首次登录需补充 |
| PUT /journal | 提交日期和单项变更，按用户和日期合并，返回刷新后的计划 |
| GET /report | free 只返回 report.bmi，active 增加 kcal、date、weeks、factor、resting |
| POST /pay | 已完成才可调用，多次调用仅首次写 paid_at |
| DELETE /assessment | 清除当前用户及所有关联数据，原凭证失效 |
| GET /healthz | 数据库可用时返回 ok |

计划示例：{"minutes":20,"place":"home","gear":"none","routine":"desk","food":"canteen","diet":"plant"}。枚举定义见 [plan.ts](src/plan.ts)。

日志示例：{"day":"2026-12-20","change":{"item":"move","done":true}}。日期替换为服务端返回的 today。change 也可为 {"swap":"noon","choice":1} 或 {"weight":65.1}。体重允许最近 30 天，传 null 移除该日体重。

按顺序提交下列四个请求体。修改答案时使用最近读取的 revision。目标与原体重方向冲突时清掉目标并撤回旧报告，需重新确认目标。相同数据重试不增加版本，有冲突返回 409，刷新后再提交。

```json
{"step":1,"revision":0,"data":{"goal":"lose"}}
{"step":2,"revision":1,"data":{"sex":"f","age":30}}
{"step":3,"revision":2,"data":{"height":165,"weight":65,"target":60}}
{"step":4,"revision":3,"data":{"activity":"medium"}}
```

goal 取 lose、keep、gain，sex 取 f、m，activity 取 low、light、medium、high。年龄 18–70 和身高 130–250 为整数。体重 30–200 kg，最多一位小数。18–19 岁、身高超出 140–210 cm、当前或目标 BMI 超出 [18.5,35) 或估算低于 1200 千卡时，只提供免费习惯计划（mode=habits），不输出热量或日期。以上为演示模型的保守边界，并非医学标准。未满 18 岁可使用本地亲子活动路线，无需上传身体数据。400 请求格式错误，401 凭证无效，409 状态冲突，413 请求过大，422 校验失败，429 限流。

```bash
BASE=http://127.0.0.1:3080
SID='替换成已完成测评的 sessionId'
curl -s "$BASE/report" -H "Authorization: Bearer $SID"
curl -s -X POST "$BASE/pay" -H "Authorization: Bearer $SID"
curl -s "$BASE/report" -H "Authorization: Bearer $SID"
```

## 数据模型

```mermaid
erDiagram
  USERS ||--o| PREFERENCES : sets
  USERS ||--o{ JOURNAL : records
  PREFERENCES {
    uuid user_id PK,FK
    jsonb settings
    date start_date
  }
  JOURNAL {
    uuid user_id PK,FK
    date day PK
    jsonb flags
    numeric weight
  }
  USERS ||--|| ASSESSMENTS : owns
  USERS ||--|| SUBSCRIPTIONS : holds
  USERS {
    uuid id PK
    char token_hash UK
    timestamptz created_at
  }
  ASSESSMENTS {
    uuid user_id PK,FK
    jsonb answers
    jsonb report
    int revision
    timestamptz updated_at
  }
  SUBSCRIPTIONS {
    uuid user_id PK,FK
    text subscription_status
    timestamptz paid_at
  }
```

[建表 SQL](schema.sql) 采用每个匿名用户一份当前测评。问题可扩展，答案用 JSONB，写入前严格校验。权限状态独立建表。事务行锁和版本号避免并发覆盖，SQL 参数化，服务端按白名单返回免费结果。原始答案需要用于续填，用户仍可自行推算结果。演示版没有账号找回、跨设备同步或自动过期清理。

## 估算依据

BMI 为体重除以身高米数的平方。[Mifflin–St Jeor 原论文](https://ajcn.nutrition.org/article/S0002-9165%2823%2916698-6/fulltext)用于估算静息消耗。活动系数 1.2、1.375、1.55、1.725，减重和增重分别调整 −250 和 +250 千卡。假设每周变化 0.25 kg，向上取整到周，按北京时间计算日期。以上活动和目标参数为可复现的演示假设，不能预测个人疗效或作为饮食处方。维持体重返回 0 周。

## 部署

[使用 Render Blueprint 部署](https://render.com/deploy?repo=https://github.com/zfen0061-lang/FitWise)。[render.yaml](render.yaml) 定义免费 Node 服务和独立免费 PostgreSQL，自动注入 DATABASE_URL。其他平台需设置 NODE_ENV=production、DATABASE_URL、PORT，执行 npm ci --omit=dev 和 npm start。首次启动使用 schema.sql，需建表权限。生产模式没有数据库连接串会拒绝启动。使用 HTTPS，反向代理层数需匹配实际部署。演示采用进程级限流，扩容需共享限流存储。

[Render 免费资源限制](https://render.com/docs/free)包括空闲休眠和数据库 30 天过期。交付前请唤醒服务并重跑 demo.mjs。请勿收集真实健康资料。

[开发规划、提示词与 AI 复盘](docs/design.md)
