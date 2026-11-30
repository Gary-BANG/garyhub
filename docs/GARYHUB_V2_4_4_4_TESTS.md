# GaryHub v2.4.4.4 验证记录

状态：源码已准备，本地验证进行中。GitHub 合并、生产安装和站内通知人数待现场记录。

## 起点

- 2026-11-29 `git fetch`：v2.4.4.3 已由 PR #58 合并到 main `577b523`（树与 v2.4.4.3 提交 `44f45d1` 相同）。本版从这个提交开分支。
- 同日公开 `https://tools.garyhub.uk/health` 与 `https://calendar.garyhub.uk/health` 都返回 `hubVersion` 2.4.4.3。这是 v2.4.4.3 已经装到生产的证据；安装输出和通知人数不在本仓库。

## 本机环境

与 v2.4.4.3 相同：Windows 11 上 Node 24.13（Calendar 单元测试需要 `node:sqlite`）、Python 3、Windows PowerShell 5.1；WSL Ubuntu 上 Node 20.20.2（与生产相同）、Python 3.10、bwrap。没有 Docker，安装器的离线构建、容器切换、HTTPS 与通知步骤只在服务器上运行。

## 单元测试

（待填）

## 电脑对局

`dist/treasure-sim-0443.js`（本地工具，不入库）每种设置 200 局，2400 局全部结束；中位回合见版本说明，与 v2.4.4.3 基本相同。同格抢夺在每种设置里都有发生。

## 页面

（待填）

## 隔离检查

（待填）

## 适配器与更新器

（待填）

## 升级包

（待填）

## 未在本机执行

Docker 离线构建、容器切换、数据备份、真实 Caddy 与 HTTPS、容器内的文件与地图哈希核对、生产站内通知人数。这些由安装器在服务器上执行，结果以现场输出为准。
