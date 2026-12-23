# Install · 安装指南

Windows 11 beta · Node.js 22+ · Codex Desktop. Read [SECURITY.md](SECURITY.md). 从可信来源解压到长期保留的目录，在项目根目录运行。无需 npm install。请保留已有配置。

1. Check / 检查环境。Run `node --version` and `node --test tests/unit.test.mjs`. Stop on failure.
2. Try one / 试用二选一。With Prism running use `node bin/codex-context-viewer.mjs start`. For stock Codex, save work and fully exit first, then use `node bin/codex-context-viewer.mjs launch`. 原版需先保存工作、完全退出再 launch，已有 Prism 用 start。
3. Verify / 验证。Run `node bin/codex-context-viewer.mjs status`. Check running=true, state.status=attached, state.attachedWindows > 0 and recent state.updatedAt. Confirm visible quota and reset time separately. 确认右上角有真实读数和重置时间，无法查看时如实说明。
4. Optional / 长期使用。Windows shortcut only / 仅创建开始菜单入口，运行 `node bin/codex-context-viewer.mjs install --no-startup --no-desktop --no-start`. Default `install` also starts the daemon, adds login startup and may create a desktop shortcut. 默认安装会自启，需用户同意。Existing entries are not removed by these flags. Keep the folder in place. Shortcut name is Codex (Context Viewer).

## Diagnostics

- waiting: check that Prism is running or use launch after saving work and closing stock Codex. 不要强制关闭窗口。Only use a known local Codex port with start --port.
- attached but blank: check Codex sign-in, open a conversation and refresh quota. 检查登录、CLI 和账号支持情况。CODEX_BIN selects the CLI, CODEX_DESKTOP_BIN the desktop executable.
- Update / 更新。Stop first, review changes, replace project files in place, rerun tests and repeat step 2. 保留运行数据。
- Stop / 停止。Run `node bin/codex-context-viewer.mjs stop`. This does not close Codex or disable its debug port. 完全退出后用普通入口启动可结束本次调试。
- Remove / 卸载。Run `node bin/codex-context-viewer.mjs uninstall` before deleting the project. Keeps local preferences and caches. 默认保留数据。Avoid --purge as it recursively deletes the runtime directory.
