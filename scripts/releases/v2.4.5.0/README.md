# GaryHub v2.4.5.0-r1 升级说明

本包从 v2.4.4.4 更新 Calendar 与 Tools/Lab：Calendar 可以从课程网站的日历订阅链接（ICS）导入截止日期；Tools 新增“专注计时”（番茄钟与白噪声，按课程记录时长，学习中心和首页显示本周时长）；游戏厅新增“棋类对弈”（五子棋、围棋、黑白棋，三档电脑）和“双人迷宫”（导航员看全图、探路者只看身边几格）。

1. 在已配置 GaryHub 更新器和 SSH 密钥的 Windows 电脑上完整解压。进入 GaryHub-v2.4.5.0-r1，双击 `RUN-UPDATE.cmd`。
2. 等待安装器报告 `8/8 COMPLETE GaryHub v2.4.5.0`。安装器核对两个服务的版本、能力组合和文件，执行 25 组隔离测试、备份、切换、HTTPS 与游戏主机核对、两个容器中的共享文件一致性检查和站内发布通知（两条）。Caddy 只读核对，不写入。
3. 打开 https://calendar.garyhub.uk/deadlines/ 加一个课程日历链接试试；打开 https://tools.garyhub.uk/focus/ 开一个番茄钟；在 https://games.garyhub.uk/play/ 开一局“棋类对弈”或“双人迷宫”。
4. `ROLLBACK.cmd` 恢复上一版应用并保留当前记录（新表和已导入的事项保留，截止日期停止同步）。两款新游戏的房间旧版打不开，回滚前最好先离开它们。`PUSH-TO-GITHUB.cmd` 用于另行同步源码审查分支。

已经运行 v2.4.4.4 的服务可直接使用本包（2026-12-01 两个服务的 `/health` 都是 2.4.4.4）。详细说明见同目录的 [版本说明](GARYHUB_V2_4_5_0.md)、[验证记录](GARYHUB_V2_4_5_0_TESTS.md)和[项目档案](PROJECT_CONTEXT.md)。
