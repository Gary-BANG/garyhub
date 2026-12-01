# GaryHub

GaryHub 是使用统一账号的个人工作空间，包含日历与私人记录、账本、待办、学习工具和服务器工具。仓库保存应用源码、脱敏文档与可复现更新器；正式服务通过经过验证的升级包部署，GitHub 合并不会自动更新服务器。

**当前源码版本 v2.4.5.1。** 游戏厅“棋类对弈”的围棋电脑（普通、精明）改由开源围棋程序 KataGo 的神经网络下棋，精明档加树搜索，9/13/19 路通用，数子时按网络判断标死子；Tools 的“专注计时”在表盘下直接调专注和休息时长，白噪声和背景声放到按钮旁、点一下就播放。上一版 v2.4.5.0 加入了课程截止日期导入、专注计时、棋类对弈和双人迷宫。

安装器 v2.4.5.1-r1 要求 Calendar 和 Tools/Lab 实际运行 v2.4.5.0。审阅基线是 PR #60 合并后的 main 提交 `209636b`。本版本已在本地验证，GitHub 合并与生产安装待记录。v2.4.5.0 已合并到 main；2026-12-01 两个服务的公开 `/health` 都显示 2.4.5.0，安装输出与通知人数未收录。完整解压后双击 `RUN-UPDATE.cmd` 安装，`ROLLBACK.cmd` 回滚，`PUSH-TO-GITHUB.cmd` 同步源码审查分支。构建命令为 `python scripts/updater/manage.py build --release 2.4.5.1 --output <新的ZIP绝对路径>`。参见[版本说明](docs/GARYHUB_V2_4_5_1.md)、[验证记录](docs/GARYHUB_V2_4_5_1_TESTS.md)及[上一版](docs/GARYHUB_V2_4_5_0.md)。

维护日期为 2026-12-01（America/Chicago）。

## 应用入口

| 入口 | 功能 | 源码 |
|---|---|---|
| [GaryHub](https://garyhub.uk) | 星空主页与入口、登录后的“今日”面板、全站搜索、统一账号与站内通知 | `lab-service/public/homepage.html`、`lab-service/public/home/`、`calendar-app/` |
| [开发者档案](https://garyhub.uk/developer/) | 按访问规则显示的开发者简介、教育背景、学业成绩、研究与项目、专业技能 | `lab-service/public/developer/`、`lab-service/homepage-privacy.cjs`、`calendar-app/profile-access.js` |
| [Calendar](https://calendar.garyhub.uk) | 日历事项与只读订阅（ICS）、课程截止日期导入（`/deadlines/`）、浏览器推送、日记、健康记录、私人账本与月度预算、固定开支、Todo、Research Dictionary、个人音乐库 | `calendar-app/` |
| [Tools](https://tools.garyhub.uk) | 可搜索工具图标与 Dock；设置中心（`/personalize/`）；专注计时（`/focus/`）、个人网站导航、学习中心、成绩规划、Markdown Viewer、PDF 浅灰转换、图片局部消除、Reading、服务器监控、AI 日志及权限控制工具 | `lab-service/` |
| [ECE 470 Lab](https://lab.garyhub.uk/lab/) | 机器人学练习、题库导入、代码运行、个人进度与作业分发 | `lab-service/public/lab/` |
| [游戏厅](https://games.garyhub.uk) | 需登录。实时房间（房间码与邀请、准备、服务器计时、掉线暂停与重连、延迟显示）：词语默契、对战猜数字、合作小车，以及可加电脑对手、支持托管的骰子抢宝箱（四张地图、道具格与武器、按名次结束、自选路线、同格抢夺）与大富翁（交易、拍卖、三种胜负方式、破产清算）；棋类对弈（五子棋、围棋、黑白棋，三档电脑，围棋的普通与精明由 KataGo 神经网络下棋；悔棋、围棋数子）；双人迷宫（导航员看全图、探路者只看身边几格）；双人轮流游戏“白日梦想家” | `lab-service/games-host.cjs`、`lab-service/public/games/`、`calendar-app/play-rooms.js`、`play-word.js`、`play-digits.js`、`play-car.js`、`play-treasure.js`、`play-treasure-maps.js`、`play-monopoly.js`、`play-stones.js`、`go-net.js`、`go-think.js`、`play-maze.js`、`games-api.js` |
| [外站链接](https://sites.garyhub.uk) | GaryHub 之外的公开网站（ECE 470 Motion Notes、光影手记摄影课程），粒子背景与悬停预览；链接在新标签页打开 | `lab-service/public/sites/` |

Calendar 使用 Node.js 20、Express 与 SQLite；Tools/Lab 使用 Node 原生 HTTP，浏览器端运行文档处理和 Python/WASM。应用依赖已包含在既有生产镜像和本地静态资源中；升级器基于现场镜像离线构建，无需在生产服务器在线安装 npm 包。

## 当前功能与使用边界

- 围棋神经网络电脑（v2.4.5.1）：`calendar-app/go-net.js` 用纯 JavaScript 读取 KataGo 模型（`calendar-app/go-net/` 里的 g170 b6c96，CC0，约 3.8 MB，来源与校验和见其 README）并计算网络，普通档按网络偏好落子，精明档加 PUCT 搜索（9 路 2.2 秒、13 路 2.6 秒、19 路 3 秒）。计算在 `go-think.js` 的一个 worker 线程里进行，空闲 10 分钟停止，最多排队 6 个，排队满或出错时这一步由原来的引擎下；新手档不变。电脑只看棋盘与公开着手。一方停一手后网络看一遍盘面，进入数子时按它的归属标死子。参见[版本说明](docs/GARYHUB_V2_4_5_1.md)。
- 专注计时时长与白噪声（v2.4.5.1）：表盘下“专注／休息 − N 分钟 +”（专注 1–180、休息 1–60、长休息 1–90 分钟，可直接输入），未开始的这一段立即换成新时长，开始后可 +5 分钟；白噪声、粉噪声、棕噪声、雨声、海浪、篝火放在按钮下面，点一下就播放，计时中随专注播放、休息时默认停。设置仍存在浏览器里。
- 课程截止日期（v2.4.5.0）：`calendar-app/course-feeds.js` 解析 ICS、按账号时区算截止日，事项从截止前 0–14 天开始、到截止日结束，提醒沿用默认提醒设置；每 6 小时同步，只改账号没改过的事项，删掉的不再加回，已完成的不动。只抓 https、443、解析到公网地址的链接（连接时与每次跳转都核对），完整链接只存服务器。每账号最多 5 个来源。参见[版本说明](docs/GARYHUB_V2_4_5_0.md)。
- 专注计时（v2.4.5.0 起）：`lab-service/public/focus/` 在页面里按真实时间计时，白噪声由 `sound.js` 用 Web Audio 生成（没有音频文件）。登录后每段专注经 `/api/hub/focus/sessions` 存到 Calendar 的 `focus_sessions`（页面生成的编号，重发不重复）；`/api/hub/focus` 返回本周汇总，Tools/Lab 再补上学习中心的课程名，学习中心顶部和首页“今天”显示本周时长。访客只能计时不记录。
- 棋类对弈与双人迷宫（v2.4.5.0）：`play-stones.js` 一个房间类型含三种棋，规则全在服务器，悔棋需对方同意，电脑只看棋盘、到执行时才计算。`play-maze.js` 是实时合作游戏，`realtime.perSeat` 让 `play-rooms.js` 给每个座位单独发帧：探路者的视图和帧里只有视野内的格子，完整迷宫只给导航员。
- 骰子抢宝箱操作（v2.4.4.4）：`move` 可带 `path`（玩家选的路线），服务器用 `checkWalk` 逐格核对；没带时 `routeOn` 选路，地图房间带宝箱时先少踩地刺。“？”格放不下的道具让对局停在 `offer` 阶段，只有本人的视图带 `offer`，`swap`（按列表位置丢道具）或 `pass` 结束这一步，超时由电脑按价值决定。视图的 `rob` 列出同一格可抢的人，`attack` 的 `hand` 在掷骰前后都可用；`state.attacked` 让每回合只有一次攻击（含走到别人格子上的抢夺）。参见[骰子抢宝箱操作](docs/GARYHUB_V2_4_4_4.md)。
- 骰子抢宝箱地图（v2.4.4.3）：房间设置有 `map` 时用新规则（`calendar-app/play-treasure.js` 的 `state.map` 分支），没有时仍是 7×7 加回合数的旧规则。地图、地形和道具数值在 `calendar-app/play-treasure-maps.js`，页面加载逐字节相同的 `lab-service/public/games/play/treasure-maps.js`，测试和安装后都核对两者一致。新操作 `attack`（宝剑／弓箭，掷骰前每回合一次）和 `discard`，道具在服务器上按格数和次数检查，别人的道具只给数量。到达目标金币的人记入 `place` 并离场，剩一人时结束。参见[骰子抢宝箱地图](docs/GARYHUB_V2_4_4_3.md)。
- 个人网站导航可作为访客临时使用。登录并勾选保存后，可自行决定是否在当前浏览器保留网站副本。账号仅同步书签信息。浏览器可从原文件或本机副本打开，清除站点数据或更换设备后需在该设备关联一次。普通选择产生的副本可通过卡片上的「更新副本」替换。参见[个人网站导航](docs/GARYHUB_V2_4_4_2.md)。
- 大富翁电脑与破产（v2.4.3.4）：三档电脑的参数都在 `calendar-app/play-monopoly.js` 的 `LEVELS`（留钱底线与看几掷、交易门槛随进度、还价比例、缺钱卖地、溢价、拍卖上限）；估值用剩余回合（`horizon`）、前方期望过路费（`exposure`）与以后的过路费（`earning`）。新房间的 `state.liquidate` 让破产按银行价清算、地产退回银行；没有这个字段的旧房间仍交给债主。
- 大富翁规则（v2.4.3.3）：设置 `mode`（rounds／classic／time）、`minutes`、`auction`、`trade`，缺省即旧规则；交易、还价、拍卖与电脑的决定都在 `calendar-app/play-monopoly.js`，状态里有按回合的资产记录和给页面按顺序播放的事件列表；电脑的理由只在电脑行动时保存（`play-rooms.js` 传 `ctx.bot`）。动画速度在 `lab-service/public/games/play/board.js`，存于本机浏览器。
- 骰子抢宝箱与大富翁（v2.4.3.2）：规则在 `calendar-app/play-treasure.js` 与 `play-monopoly.js`，各自声明 `seatCount`（座位数随房间设置）与 `away: 'autoplay'`；`play-rooms.js` 在掉线宽限后或连续两次超时后让“普通”电脑托管该座位，本人用 `takeover` 接管，只有所有真人离开才暂停。宝箱内容、别人的暗夹与道具、牌序不发给页面，电脑也只看公开信息。两款共用页面上的 `lab-service/public/games/play/board.js`（格子棋盘、棋子逐格走、骰子动画）。
- 合作小车（v2.4.3.1）：实时游戏在 `play-car.js` 声明 `realtime`，由 `play-rooms.js` 每秒推进 20 次并向房间发帧；操作走 `in` 消息（只接受该座位负责的字段，不存盘），呼叫走 `say`，两者有单独额度。物理与赛道在 `calendar-app/play-car-sim.js`，页面加载逐字节相同的 `lab-service/public/games/play/car-sim.js`（测试与安装后核对两者一致）。一方掉线立即松开其按键，3 秒后暂停，回来后倒数 3 秒。只有关键时刻（出界、撞锥、捡币、过检查点、倒数结束）存入 `play_rooms`。
- 实时房间（v2.4.3.0）：页面经 `wss://games.garyhub.uk/api/hub/play/socket` 连接；Tools/Lab 只在 games 主机、只对这一路径接受 WebSocket 升级并原样转发到 Calendar，Calendar 让握手经过会话与账号检查，只接受 games 来源。WebSocket 服务端是 Node 原生实现（`play-socket.js`），没有新依赖。房间在 Calendar 内存中运行，每次变化写入 `play_rooms`，服务重启后进行中的对局以暂停状态恢复；每人只收到自己座位的视图，未揭晓的词和密码不离开服务器；掉线 10 秒后暂停计时，所有人回来后继续。每个账号最多 3 个未结束的房间；30 分钟没人用的大厅、7 天无进展的对局自动关闭。新游戏按 `play-word.js`／`play-digits.js` 的函数接口写规则，在 `play-rooms.js` 的 `GAMES`、`games-host.cjs` 的资源列表登记，并在 `public/games/play/` 注册页面渲染器。
- 游戏厅（v2.4.2.0）：`games.garyhub.uk` 由 Tools/Lab 容器的 `games-host.cjs` 提供，只开放大厅、对局页（需登录）、自身脚本样式和账号／游戏接口，使用严格 CSP，其他主机的 `/games/` 返回 404；该来源在 Calendar 与 Lab 中明确加入可信列表（不改 Compose）。对局存在 Calendar 的 `dream_games`（`/api/hub/games`），每一步按修订号条件写入，只有双方能读取，未揭开盒子的内容和顺序在结束前不返回给任何一方；轮到谁谁收到站内通知，推送跟随“事项提醒”的推送设置与免打扰；30 天无进展的对局过期。新增游戏时在 `public/games/` 加页面并在 `games-host.cjs` 的允许列表登记。
- 主页、工具台与通知（v2.4.1.6）：主页“今天”卡片和入口顺序、工具台置顶／隐藏／最近使用都是账号偏好；“通知与提醒”按类别选择站内、推送或邮件（网站更新始终有站内通知，推送／邮件只补发一天内未读的更新说明），推送免打扰按账号时区，新建事项默认提醒由日历表单应用，设备列表与日历订阅经 `/api/hub/notify` 管理。关闭邮件提醒时，Calendar 用 `reminder_deliveries` 占位让独立提醒 worker 跳过，worker 本身不改动。
- 设置补齐（v2.4.1.5）：强调色与界面密度经 `brand.css` 作用于带 GaryHub 页头的页面（学习中心与本地工具保留各自配色）；周起始日用于日历与日记日期格，日期格式用于日历列表、记账、日记、主页“今日”和搜索结果（存储与输入仍为 YYYY-MM-DD），日历默认视图决定打开时的视图；学习中心代码字体与公式大小存于学习中心记录。这五个显示设置镜像到共享 Cookie，以账号值为准。
- 设置中心（v2.4.1.4）：`tools.garyhub.uk/personalize/` 分六节，偏好存在 Calendar 的 `user_preferences`（`/api/hub/preferences`，固定取值、原子合并），时区仍是账号的 `users.timezone`，学习中心阅读设置仍存在学习中心自己的记录。共享 `hub-prefs.js` 在每个页面早期加载：统一日夜主题（`.garyhub.uk` 下 Cookie `garyhub_prefs`，页面 ◐ 按钮保留并保存到账号），登录后把账号偏好写入各页原有缓存，并把伙伴、语言、记账币种、工具台布局的改动保存回账号；访客只在浏览器保存。主页与开发者页固定星空深色。
- 页头、搜索与今日（v2.4.1.3）：标志、页头、按钮形状来自两个服务里相同的 `brand.css`；≤760 px 时 `hub-nav.js` 把导航收进菜单。站点图标由 `scripts/branding/make_icons.py` 生成。主页“今日”读 `/api/hub/today`（Calendar 按账号时区汇总，Tools/Lab 补充学习中心在读讲义）。搜索面板 `hub-search.js` 在主页、开发者页、工具台和 Calendar 首页可用：工具与页面在浏览器内匹配，个人记录经 `/api/hub/search` 只查当前账号的日程、待办、日记、账本备注和科研词典（主页与工具台另含讲义标题）。
- 免登录与公开卡（v2.4.1.3）：三个本地工具对访客开放，CSP 不变，学习中心讲义仍需登录。开发者页没有可见栏目时显示 `lab-service/public/developer/public-card.json` 的公开卡片（非私人文案，可直接修改），其余栏目照旧按访问规则返回。
- 日历订阅、推送与提醒（v2.4.1.3）：Calendar“账号与提醒设置”中生成只读订阅地址（只存哈希，可重新生成或关闭）和为当前设备开启浏览器推送（iPhone／iPad 需先添加到主屏）。事项提醒按邮件提醒时间推送；A 股到价提醒（普通订阅 3 个、A 股 VIP 20 个，交易时段每分钟检查）触发后发站内通知并推送。记账页的月度预算按所选汇总币种折算，CSV 导出带 BOM 并防公式注入。
- 主页与开发者档案（v2.4.1.0）：主页只放站点入口，不含个人信息；星空在“减少动态效果”时静止，后台标签页暂停。开发者档案的正式文案保存在服务器 `/lab/developer-profile.json`（源码仓库只有格式示例 `docs/developer-profile.example.json`；私有文件由 v2.4.1.0 升级包上传，之后的版本基于现有镜像构建并保留它）。管理员在 Tools 用户管理页的“开发者档案访问控制”分别为路人、普通用户和订阅用户设置默认可见栏目与访问码，管理员始终可见，访问码解锁 24 小时，“预览”打开对应身份看到的开发者档案。服务器只返回允许的栏目；页面只在 garyhub.uk 提供。
- A 股行情：Tools → A 股行情（`https://calendar.garyhub.uk/stocks/`），继续限定订阅账号。左栏检索／收藏切换，宽屏详情默认展示分时与五档盘口，日 K 与财报按展开读取；暖色日夜主题覆盖图表。每人最多 3 组 × 5 只。A 股 VIP 在用户管理独立开关，未开通账号不显示普通等级。

- 成绩规划与学习中心接入现有网站伙伴；订阅用户和管理员可在学习中心授权当前 Markdown，开启“讲义答疑”。对话面板加宽，独立保留最近 10 轮问答，按模型能力开启思考，结合讲义与模型知识讲解。 仅当前讲义（最多 60,000 字符）在明确同意后发给所选 AI 服务商；图片、链接和其他文档不读取。授权有效一小时，每次提问都从提问时起续期一小时，连续一小时不提问才到期（v2.4.0.4），关闭答疑开关/切换文档后清除本次答疑，收起对话框保留会话；换服务商需重新授权。单个模型最多等待 105 秒、整条问题 140 秒、Lab 转发 160 秒（v2.4.0.3）。Markdown 和公式复用现有本地渲染组件（KaTeX）；含文字的公式在对话框中单行显示，过宽时横向滚动（v2.4.1.1）；代码块保留原有行、不自动换行，过长时横向滚动（v2.4.1.2）。答疑不使用日程操作或搜索工具。
- Tools 管理员入口的服务状态、服务器监控、AI 日志图标已区分；Reading 说明/关联旧账号链接只显示给管理员，订阅阅读功能权限保持不变。
- 普通通知按创建时间保留 14 天，启动时、每分钟与读取时清理；主页、Calendar、Network Access 支持当前账号/分类的全部普通消息一键已读/删除。邮箱验证等 `account`、`security`、`required` 通知不参与自动清理及批量操作。发布记录保留以防旧通知重发。
- 网站伙伴米露：首页与 Tools 显示可拖动的米露，默认松手即停；设置中可切换重力模式，从高处松手会开伞落地。成绩规划、学习中心、Lab 和 Calendar 的日历、账本、固定支出、待办、日记、健康记录、科研词典、音乐页面默认显示收起的小米露；窄屏同样默认收起。点击米露可用中英文描述需求（输入框多行，回车发送、Shift+回车换行；点击对话框以外的空白处、× 或 Esc 收起，v2.4.0.3），浏览器内本地匹配推荐站内工具，只推荐当前账号可打开的工具，对话只保存在当前页面内存；本地向导不调用外部模型（AI 日程助手见下条）。收起／关闭／重力模式保存在 `.garyhub.uk` 偏好 Cookie，位置按子站保存在浏览器。源码在 `lab-service/public/companion/`，Calendar 的 `calendar-app/public/companion/` 是逐字节相同的副本。
- AI 助手（v2.2.0.0 起，v2.3.0.0 扩展）：管理员在 Tools 用户管理页的“AI 助手”卡片填写服务商 API Key、主模型（默认智谱免费 `glm-4.7-flash`）、备用模型（默认付费 `glm-4-flashx-250414`）、是否允许联网搜索和各等级每日次数并启用后，登录账号的伙伴改用 AI 回答（OpenAI 兼容 chat completions）。
  - 工具：查看某段日期的日程、准备添加、准备删除（先查到事项编号）、打开站内页面，以及联网搜索（智谱 Web Search `search_std`，回答附来源链接）。同一条消息不能既搜索网页又处理日程，避免网页内容影响私人数据。
  - 添加／删除只生成待确认卡片，用户点“确认”后服务器才写入自己的日程，卡片 15 分钟后失效，他人无法确认。
  - 每日次数按普通用户／订阅用户／管理员分别设置，默认对话 200／200／500（每条消息的保护上限）、日程操作 30／50／200、联网搜索 5／30／100；日程操作和搜索在消息实际用到时各计 1 次，用完时伙伴直接说明“今日额度已用完”。
  - 普通聊天中 GLM 4.5 起的模型请求时关闭思考；始终思考的 GLM-5.3 系列（如 `glm-5.3-flash`、`glm-5.3-flashx`）改用最低思考强度 `reasoning_effort: "low"`，其他模型若同样拒绝关闭思考，会自动改用这种方式重试一次并记住（v2.3.0.1）。
  - 主模型出错（限流、超时、5xx）时，同一条消息自动改用备用模型；两者都失败时提示“AI 服务暂时繁忙”，本条不计次数。密钥被拒（401／403）不切换，提示联系管理员。
  - 服务器为每个账号保存最近 5 轮对话（第 8 轮时模型看到第 3–7 轮），换页面也能接上；伙伴“⋯”菜单可清空。
  - 用户消息、最近 5 轮对话、相关日程和搜索词会发送给所选服务商；API Key 只存在 Calendar 数据库，不会返回浏览器或写入日志。
  - 管理员工具“AI 日志”（`https://tools.garyhub.uk/ai-logs/`）显示最近 24 小时概况、按用户统计、每条消息的模型／是否切换／计次／Token／耗时，以及全部错误（服务商状态码、错误代码、是否已由备用模型恢复）。只记录元数据，不保存对话内容，保留 30 天。
  - 游客、未启用或对话次数用完时回到本地向导。源码为 `calendar-app/assistant-api.js`、`lab-service/public/companion/assistant.js`、`lab-service/public/assistant-admin.js` 与 `lab-service/public/ai-logs/`。
- 伙伴角色：聊天面板设置中的“换个伙伴”可在米露（所有访问者）、栗栗（登录账号）以及布丁、页芽、小航（订阅用户与管理员）之间切换；对话保留，选择随偏好 Cookie 同步，账号权限变化时自动回到可用角色。这是界面权益，角色图片与其他页面资源一样公开。新角色只在被选中时加载。米露与栗栗（v2.3.0.2 起）是分层矢量骨骼角色，头、耳、尾、爪单独转动并切换表情；布丁（v2.3.0.3 起）在此基础上由 `puppet.js` 驱动弹簧耳尾、摸头、待机小动作和睡觉；页芽、小航仍按整张姿态图切换。
- 外站链接 `sites.garyhub.uk`：由 Tools/Lab 容器提供的公开静态页，只开放页面、样式、脚本和预览图，并使用严格 CSP；其他主机的 `/sites/` 返回 404。背景为景深粒子、极光与流星，鼠标附近的条目按 Tools Dock 方式放大，宽屏且使用鼠标时在列表旁显示网站预览图；减少动态效果时只绘制静止画面。语言跟随共享 `garyhub_language` Cookie。新增网站时在 `lab-service/public/sites/index.html` 加一行，再运行 `python scripts/sites/capture_thumbnails.py`（需本机 Edge/Chrome 与 Pillow）生成预览图。
- ECE 470 Lab 题干与解析支持 `$...$`、`$$...$$`、`\(...\)`、`\[...\]`，常见旧式 ASCII 数学记法可自动排版。题目切换、运行与提交后保持排版；无法解析的内容显示原文。转换只影响显示，首次提交前仍隐藏公式答案与解析。
- 学习中心按账号保存课程、讲次、进度与配图，支持 Markdown、文件夹、ZIP 和 GitHub 导入。课程／讲次左栏可用图标收起；Lecture Notes 可在新标签页直接打开当前讲义的 Markdown Viewer。
- Markdown Viewer 支持源码编辑、公式、表格及 ZIP 内配图。章节默认收起，可逐节或全部展开；左侧层级目录默认收起，点击标题自动展开并定位。普通本地文件在浏览器处理；学习中心讲义通过既有登录接口读取，账号变化后清除已打开的私人讲义。Viewer 编辑仅留在本次页面，不写回原讲义或文件。
- 普通账号最多保存 5 项固定开支、5 条 Todo、每条 10 个 points；订阅用户和管理员保留现有 300 项／条和每条 100 points 上限。已有超额内容保留，已完成／停用内容仍计数。
- 订阅用户和管理员可上传个人 MP3：每人最多 10 首、单首 20 MiB、合计 100 MiB；应用管理的 R2 音乐对象总上限为 8 GiB。选曲随账号保存，降级后使用默认音乐，原文件保留。默认音乐不要求配置 R2；个人音乐需要管理员完成私有桶配置。
- 成绩规划、学习中心与三个实用工具页使用现有音乐选曲、播放进度和多标签页协调，只提供 Play Music 按钮。原有主页／Calendar／Tools 的 Music Library 入口保留。实用工具页仅对 R2 音频新增 media-src 许可，文件处理仍受本机连接限制。
- Research Dictionary、账本、讲义与练习数据按账号隔离；管理员身份不额外授予读取他人私人内容的权限。界面支持中文、英文和日夜主题。

ZIP 阅读支持普通未加密 stored／DEFLATE ZIP，不支持 RAR、7z、多卷或 ZIP64；只加载允许的本地位图。完整格式与大小限制见[项目档案](docs/PROJECT_CONTEXT.md)。

## 从这里维护项目

**AI 或维护者开始更新前，先读 [AGENTS.md](AGENTS.md)、[项目档案](docs/PROJECT_CONTEXT.md) 和[固定更新流程](docs/UPDATE_WORKFLOW.md)。**

```bash
python scripts/updater/manage.py context
python scripts/updater/manage.py plan --base <实际审阅的基础提交>
python scripts/updater/manage.py check
```

用独立分支开发，按实际行为变化选择测试；同步 README、项目档案、发布清单、版本说明与验证记录，再通过统一入口生成 upgrade ZIP。每次发布都必须检查根 README 的版本、功能、文档链接和状态表述；长期规则以 `docs/UPDATE_WORKFLOW.md` 为准。

## v2.3.1.0 安装与回滚（历史）

完整解压后双击 `RUN-UPDATE.cmd`；两服务须实际运行 v2.3.0.4。更新器继续执行严格预检、9 项隔离检查、一致备份、切换、健康/HTTPS/资源和通知去重核对。`ROLLBACK.cmd` 恢复 v2.3.0.4 应用并保留当前记录；进程内答疑授权随重启结束。`PUSH-TO-GITHUB.cmd` 在独立 worktree 准备审查分支，不强推、不自动合并。

构建：`python scripts/updater/manage.py build --release 2.3.1.0 --output <新的ZIP绝对路径>`。参阅 [更新说明](docs/GARYHUB_V2_3_1_0.md) 和 [验证记录](docs/GARYHUB_V2_3_1_0_TESTS.md)。真实浏览器桌面/手机、Windows 双击、真实模型及生产 HTTPS 仍需现场验收。

## v2.3.0.4 安装与回滚（历史）

完整解压后双击 `RUN-UPDATE.cmd`；安装前两服务须运行 v2.3.0.3。沿用更新器的严格预检、隔离验证、备份、切换、HTTPS/资源核对和通知去重。`ROLLBACK.cmd` 恢复 v2.3.0.3 应用、保留当前数据；已清理/删除的通知不会重新生成。`PUSH-TO-GITHUB.cmd` 使用独立 worktree 准备审查分支，不强推、不自动合并。

构建：`python scripts/updater/manage.py build --release 2.3.0.4 --output <新的ZIP绝对路径>`。详见 [更新说明](docs/GARYHUB_V2_3_0_4.md)与[验证记录](docs/GARYHUB_V2_3_0_4_TESTS.md)。真实浏览器桌面/手机排版、Windows 双击安装和生产 HTTPS 仍需现场验收。

## v2.3.0.3 安装与回滚（历史）

v2.3.0.3 只替换静态伙伴文件（`companion/pet.js`、`pet.css`、`characters.js`、`boot.js`，新增 `companion/puppet.js` 与 `companion/characters/pudding/rig.svg`）和各页面的版本引用：安装前两服务必须均实际运行 v2.3.0.2；流程与 v2.3.0.2 相同（隔离验证沿用 v2.3.0.0 的 7 项检查，资源哈希按 2.3.0.3 重算，新增三处伙伴文件在三个主机上的核对）。安装后以订阅或管理员账号选布丁，试重力落地、在头上来回划摸头、放置一分钟看它睡觉。`ROLLBACK.cmd` 恢复 v2.3.0.2 应用，保留当前记录与设置；布丁回到整张姿态图。构建入口为 `python scripts/updater/manage.py build --release 2.3.0.3 --output <新的ZIP绝对路径>`。

## v2.3.0.2 安装与回滚

v2.3.0.2 只替换静态伙伴文件（`companion/pet.js`、`companion/characters.js`、新增 `companion/characters/lili/rig.svg`）和各页面的版本引用：安装前两服务必须均实际运行 v2.3.0.1；流程与 v2.3.0.1 相同（隔离验证沿用 v2.3.0.0 的 7 项检查，资源哈希按 2.3.0.2 重算，新增三处伙伴文件在三个主机上的核对）。安装后登录账号，在伙伴面板“换个伙伴”选栗栗，切到重力模式从高处松手，确认落地时闭眼、起身后开心并会眨眼。`ROLLBACK.cmd` 恢复 v2.3.0.1 应用，保留当前记录与设置；栗栗回到整张姿态图。升级包只能新增或替换文件，栗栗旧的姿态 SVG 保留在服务器上但不再使用。构建入口为 `python scripts/updater/manage.py build --release 2.3.0.2 --output <新的ZIP绝对路径>`。

## v2.3.0.1 安装与回滚

v2.3.0.1 只替换应用文件：安装前两服务必须均实际运行 v2.3.0.0；流程与下面 v2.3.0.0 相同（隔离验证沿用 v2.3.0.0 的 7 项检查），安装后在“AI 助手”把主模型设为 `glm-5.3-flash`（备用可设 `glm-5.3-flashx` 或保留 `glm-4-flashx-250414`）并点“测试连接”。`ROLLBACK.cmd` 恢复 v2.3.0.0 应用，保留当前记录与设置；回滚后 GLM-5.3 模型会再次报错，请先把模型改回 `glm-4.7-flash`。构建入口为 `python scripts/updater/manage.py build --release 2.3.0.1 --output <新的ZIP绝对路径>`。

## v2.3.0.0 安装与回滚

1. 安装前，Calendar 与 Tools/Lab 必须均实际运行 v2.2.0.0。源码版本不能代替现场版本证据；版本或源码不符时安装器在改动前停止。
2. 完整解压 upgrade ZIP，在 Windows 双击 `RUN-UPDATE.cmd`，使用已有 OpenSSH 与 SSH 密钥。安装器执行源码／配置核对、离线构建、合成数据隔离验证（`assistant-http.cjs` 用容器内的模拟模型与搜索服务，覆盖备用模型、失败不计次、搜索、记忆、分级次数和 AI 日志，不需要真实 Key）、一致性备份、切换、HTTPS 与资源校验。
3. 部署健康后，向全部已批准且启用的账号（含管理员）发布未读站内通知，并核对人数和去重。执行输出用于确认生产是否完成。
4. 已保存的 API Key、主模型和启用状态保持不变；备用模型默认 `glm-4-flashx-250414`、联网搜索默认开启、次数为上述默认值。管理员在 `https://tools.garyhub.uk/admin/` 的“AI 助手”核对后点“测试连接”（会分别测试主模型、备用模型和一次约 0.01 元的搜索），再到 `https://tools.garyhub.uk/ai-logs/` 查看记录。
5. `ROLLBACK.cmd` 恢复本次安装前的 v2.2.0.0 应用和有效配置，保留当前用户记录；新增的列和 `assistant_quota`／`assistant_memory`／`assistant_calls`／`assistant_errors` 表留在数据库中但不再被使用（均无指向用户表的外键，不影响旧版账号删除）。若已有后续部署或配置变化，回滚会停止等待核对。
6. `PUSH-TO-GITHUB.cmd` 使用独立工作目录准备并推送审查分支，保留原工作区，不强推、不自动合并 `main`。默认本地仓库为 `D:\Codes\Own_Project\garyhub`。

构建入口：

```bash
python scripts/updater/manage.py build --release 2.3.0.0 --output <新的ZIP绝对路径>
```

Windows 工作区若启用 `core.autocrlf`，请在 `core.autocrlf=false` 的独立 worktree 中构建，使包内文件与资源哈希都使用仓库中的 LF 字节。

详见 [v2.3.0.3 说明](docs/GARYHUB_V2_3_0_3.md)与[验证记录](docs/GARYHUB_V2_3_0_3_TESTS.md)、[v2.3.0.2 说明](docs/GARYHUB_V2_3_0_2.md)与[验证记录](docs/GARYHUB_V2_3_0_2_TESTS.md)、[v2.3.0.1 说明](docs/GARYHUB_V2_3_0_1.md)与[验证记录](docs/GARYHUB_V2_3_0_1_TESTS.md)、[v2.3.0.0 说明](docs/GARYHUB_V2_3_0_0.md)与[验证记录](docs/GARYHUB_V2_3_0_0_TESTS.md)、上一版 [v2.2.0.0 说明](docs/GARYHUB_V2_2_0_0.md)及[发布通知规则](docs/RELEASE_POLICY.md)。

## 部署与私密数据

正式运行目录为 `/opt/my-services`，不是 Git working tree。**有效配置以 `/opt/my-services/garyhub-active-deployment.json`、实际容器镜像和挂载为准。** 不要直接套用旧文档的 Compose 路径或在服务器执行未经验证的 `git pull`。

Calendar 数据挂载 `/app/data`，Lab 数据挂载 `/data`，实际宿主路径须现场核对。保留现有共享登录 Cookie、明确 Origin、CSRF、TOTP 能力组合、R2 只读配置挂载和 Reading／监控／VPN 集成。Caddy 是 HTTPS 入口；相关外部服务与网络配置按既有配置继承。

不得提交 `.env`、私有 Compose、数据库、会话、密钥、邮件授权、生产备份、`homepage-protected.json`、`profile-private.json` 或 `developer-profile.json`。GitHub 不是数据库备份；恢复数据库前必须评估备份之后的用户操作。

## 文档导航

| 文档 | 用途 |
|---|---|
| [项目档案](docs/PROJECT_CONTEXT.md) | 当前源码、已知生产证据、模块定位与数据边界 |
| [固定更新流程](docs/UPDATE_WORKFLOW.md) | 每次更新必须遵循的开发、验证、文档与交付流程 |
| [统一更新器](scripts/updater/README.md) | context／plan／check／build 与源码同步工具 |
| [当前版本清单](releases/current.json) | 源码版本及对应发布清单 |
| [v1.4.3.2](docs/GARYHUB_V1_4_3_2.md) | 本版继承的 Lab 公式排版与工具页音乐 |
| [v1.4.3.0](docs/GARYHUB_V1_4_3_0.md)／[R2 配置说明](docs/GARYHUB_V1_4_3_0_CLOUDFLARE.md) | 本版继承的订阅额度与音乐存储规则 |
| [架构](docs/ARCHITECTURE.md)／[数据与备份](docs/DATA_AND_BACKUP.md) | 系统背景与备份原则；历史路径须现场复核 |
| [历史升级与回滚记录](docs/UPDATE_GUIDE.md) | 早期部署记录，不作为当前有效 Compose 的依据 |

旧服务器迁移、已退役 Study 服务及早期版本说明保留在 `docs/`，历史记录不代表当前部署状态。仓库地址：[Gary-BANG/garyhub](https://github.com/Gary-BANG/garyhub)，默认分支 `main`。
