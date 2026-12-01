# GaryHub v2.4.5.1-r1 升级说明

本包从 v2.4.5.0 更新 Calendar 与 Tools/Lab：游戏厅“棋类对弈”的围棋电脑（普通、精明）改由开源围棋程序 KataGo 的神经网络下棋，精明档加树搜索，9/13/19 路都可用，数子时按网络判断标死子；“专注计时”在表盘下直接调专注和休息时长（开始后可 +5 分钟），白噪声和背景声移到按钮旁边、点一下就播放。

1. 在已配置 GaryHub 更新器和 SSH 密钥的 Windows 电脑上完整解压。进入 GaryHub-v2.4.5.1-r1，双击 `RUN-UPDATE.cmd`。
2. 等待安装器报告 `8/8 COMPLETE GaryHub v2.4.5.1`。安装器核对两个服务的版本、能力组合和文件，执行 26 组隔离测试、备份、切换、HTTPS 与游戏主机核对、容器里的网络文件校验和与本版代码标记、站内发布通知（两条）。Caddy 只读核对，不写入。
3. 在 https://games.garyhub.uk/play/ 开一局 9 路围棋，加“精明”电脑试试（每步约 2～3 秒）；打开 https://tools.garyhub.uk/focus/ 调一下时长、点“白噪声”。
4. `ROLLBACK.cmd` 恢复 v2.4.5.0 应用并保留当前记录（围棋电脑回到原来的引擎，正在进行的对局可以继续）。`PUSH-TO-GITHUB.cmd` 用于另行同步源码审查分支。

已经运行 v2.4.5.0 的服务可直接使用本包（2026-12-01 两个服务的 `/health` 都是 2.4.5.0）。网络文件 `calendar-app/go-net/g170-b6c96-s175395328-d26788732.bin.gz` 约 3.8 MB，CC0。详细说明见同目录的 [版本说明](GARYHUB_V2_4_5_1.md)、[验证记录](GARYHUB_V2_4_5_1_TESTS.md)和[项目档案](PROJECT_CONTEXT.md)。
