# Codex 额度胶囊 · Codex Quota Capsule

[English](README.md)  ·  [安装与卸载](INSTALL.md)  ·  [隐私说明](SECURITY.md)  ·  [查看动图](docs/demo.gif)

**�?Codex 桌面版右上角直接看剩余额度�?* 点开胶囊，就能看到每个窗口何时重置、按现在的速度能不能撑到重置。写代码时不用再切到托盘或网页�?
Windows 11 测试�?· Node.js 22 及以�?· MIT 开�?· 可单独使用，也能搭配 Codex Prism

![Codex 额度监控插件示例�? 小时剩余 82%，每周剩�?32%，下方分别显示重置时间](docs/zh-CN.png)

图里 **5 小时额度还剩 82%，周额度只剩 32%**。再看下面的时间条，本周还有 39% 的时间才重置。照这个速度用下去，周额度可能先耗尽。图中为演示数据，实际窗口以账号返回为准�?
## �?AI 帮你安装

把下面一段发给能操作本机�?AI 助手�?
> 帮我试用 Codex 额度胶囊 https://github.com/TsunamiFisher/codex-quota-capsule 。先�?INSTALL.md �?SECURITY.md，核对本�?Node.js �?Codex Desktop，优先复用正在运行的 Prism。保留已有配置，先不开机自启。验证插件已连接，并确认右上角能看到真实额度。需要退�?Codex 或设置自启时先征得我同意�?
## 手动试用

下载仓库 ZIP 并解压到可信目录，或用下面的命令克隆。插件通过本机调试连接�?Codex 窗口中运行代码，读取本地会话日志，不修改应用安装包。运行前请看[隐私与安全说明](SECURITY.md)�?
```powershell
git clone https://github.com/TsunamiFisher/codex-quota-capsule.git
cd codex-quota-capsule
node --version
node --test tests/unit.test.mjs
```

无需安装 npm 依赖。按你的情况**选一�?*执行�?
| 当前情况 | 在项目目录执�?|
| --- | --- |
| 已经�?Prism 打开 Codex | `node bin/codex-context-viewer.mjs start` |
| 使用原版 Codex，已保存工作并完全退�?| `node bin/codex-context-viewer.mjs launch` |

运行 `node bin/codex-context-viewer.mjs status`，确认状态为 **attached**，连接窗口数至少�?1。再打开对话，点一下右上角，核对百分比和重置时间。试用后可运�?`node bin/codex-context-viewer.mjs stop` 停止插件�?
## 常见问题

**Codex 怎么�?5 小时和每周剩余额度？** 右上角默认显示剩余百分比。点击胶囊查看各自的重置倒计时，也可以在设置里切换成显示已用比例。账号返回的窗口可能不同�?
**为什么上下文还有空间，额度却快没了？** 上下文占用是当前对话装了多少内容的估算。额度是账号在一段时间内可用的限额，多个对话可能共用�?
**速度和费用准确吗�?* 速度按整轮耗时估算，可能包含工具等待时间。总览中的 API 等值费用仅供参考，实际账单以服务方为准。还可查看缓存命中率�?6 周热力图和历史用量�?
**能和 Prism 一起用吗？** 可以。插件会尝试复用 Prism 已开启的本机调试端口。设置里可在顶部标题栏和对话工具栏之间切换。窗口过窄时部分指标会折叠�?
**显示横线或旧数据怎么办？** 横线表示暂时没有数据，过期标记表示上次读数。请检查登录状态和 Codex CLI，详见[排查步骤](INSTALL.md#diagnostics)�?
**这是官方插件吗？** 这是独立开发的桌面扩展，与 OpenAI 无隶属关系。额度来�?Codex app-server，界面挂载依赖桌面版内部结构，升级后可能需要适配。目前主要在 Windows 11 测试，其他系统尚未充分验证�?
项目原名 **Codex Context Viewer**，沿用原命令路径和快捷方式名称。界面灵感来�?[Antigravity Context Viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer)。[MIT 许可](LICENSE) · [长期安装、更新与卸载](INSTALL.md)
