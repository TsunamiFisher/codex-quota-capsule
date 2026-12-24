# Codex Quota Capsule

[绠�浣撲腑鏂?路 Codex 棰濆害鑳跺泭](README.zh-CN.md)  路  [Installation](INSTALL.md)  路  [Privacy](SECURITY.md)  路  [Demo](docs/demo.gif)

**See your remaining Codex quota in the top-right corner of Codex Desktop.** Click the title bar to compare each usage limit with the time until it resets. Keep the conversation open the whole time.

Windows 11 beta 路 Node.js 22+ 路 MIT 路 Works with or without Codex Prism

![Codex Desktop quota monitor showing 82% left for 5 hours and 32% left for the week, with separate reset clocks. Sample data.](docs/en.png)

In this example the weekly window has **32% of its quota left and 39% of its time left**. At that pace, you could hit the weekly limit before it resets, even with 82% left in the shorter window. Your account determines which windows appear.

## Install with an AI assistant

Copy this into a coding assistant with access to your machine.

> Help me try Codex Quota Capsule from https://github.com/TsunamiFisher/codex-quota-capsule. Read INSTALL.md and SECURITY.md first. Check Node.js and Codex Desktop, reuse Prism if available, and keep my existing configuration. Try it without startup entries. Verify both the connection and the visible quota. Ask before closing Codex or enabling login startup.

## Try it on Windows

Download and extract the repository ZIP or clone it below. Use a folder you trust. The viewer runs local JavaScript inside Codex through a loopback debugging connection and reads local session logs. It does not patch the installed app. [Read the security notes](SECURITY.md) before running it.

```powershell
git clone https://github.com/TsunamiFisher/codex-quota-capsule.git
cd codex-quota-capsule
node --version
node --test tests/unit.test.mjs
```

Pick **one** command. No npm install is needed.

| Your setup | Run from the project folder |
| --- | --- |
| Codex Prism is already running | `node bin/codex-context-viewer.mjs start` |
| Standard Codex Desktop, fully closed after saving work | `node bin/codex-context-viewer.mjs launch` |

Run `node bin/codex-context-viewer.mjs status`. Look for **attached** and at least one attached window. Open a conversation and confirm the capsule shows a percentage and reset time. Stop with `node bin/codex-context-viewer.mjs stop`. [Persistent installation, updates and removal](INSTALL.md)

## What the numbers mean

| Indicator | Source and interpretation |
| --- | --- |
| 5H / 7D | Account rate limits from Codex app-server. Toggle remaining or used. Reset forecasts depend on recent pace. |
| Context | Estimated occupancy of the active conversation, reconstructed from local session events. This is separate from your subscription limit. |
| Speed and cache | Estimated output tokens per second over a turn and cached input share. Tool time can affect speed. |
| Usage | Token totals, a 16-week heatmap and local history. API-equivalent cost estimates are illustrative, not a bill. |

Switch between the title bar and conversation toolbar in Settings. The interface defaults to Chinese. Select **璁剧疆 鈫?EN** for English. The optional CLI button opens a terminal in the current workspace.

## FAQ

**Can I see Codex limits without opening a tray app?** Yes. The monitor lives inside Codex Desktop. Narrow windows may collapse some indicators.

**Why is the quota missing?** A connected window can still lack account data. Check sign-in and CLI availability. A dash means unavailable. A stale reading is the last known value. [Troubleshoot](INSTALL.md#diagnostics)

**Is this an official Codex plugin?** This independent desktop add-on is unaffiliated with OpenAI. It uses the app-server for account data and a separate, unofficial UI integration. Desktop updates can affect placement. Windows 11 is the primary test environment. Other platforms remain unverified.

Formerly **Codex Context Viewer**. Existing CLI paths and shortcut names are retained. Inspired by [Antigravity Context Viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer). [MIT license](LICENSE)
