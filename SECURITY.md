# Security & privacy · 安全与隐私

The viewer injects local JavaScript into Codex via loopback CDP. This grants substantial access to the window. Only use trusted code and a private project folder. The UI bundle can reload on file changes. Never expose or forward the debugging port.

插件通过本机调试端口在 Codex 内运行代码，界面文件可热重载。只运行可信版本，不要共享项目写权限或转发端口。

Account data comes through the signed-in Codex app-server, which may contact OpenAI. Session tracking reads local JSONL files that can contain messages. Logs, paths, workspace names and usage caches may be sensitive. Windows runtime data defaults to %LOCALAPPDATA%/CodexContextViewer. CCV_DATA_DIR overrides it.

额度由已登录的 Codex 服务提供。会话日志可能包含对话正文。请勿上传凭据、原始日志、状态文件或未打码的截图。反馈时仅提供版本、脱敏错误和复现步骤。Never paste credentials into installation prompts.
