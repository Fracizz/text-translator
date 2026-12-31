# Text Translator · 文本翻译

一个可以自己部署的中文翻译网页。粘贴普通文本，按 **Ctrl + Enter** 或 **⌘ + Enter** 翻译，支持中英互译、指定目标语言、双栏对照和一键复制。手机上自动切换为上下布局。

| 翻译引擎 | 如何开始 | 文本发送到哪里 |
| --- | --- | --- |
| Microsoft Edge | 默认选中，免填 Key | 浏览器直连微软 |
| 谷歌翻译 | 点击「谷歌」，免填 Key | 浏览器直连谷歌 |
| OpenCode Go | 填写 API Key 并选择工作区模型 | 浏览器通过自部署的 Go 服务转发给 OpenCode |

浏览器会记住上次选用的引擎。免费接口可能限流或变更，且需要浏览器所在网络能够访问服务商。翻译失败时可以手动切换，程序不会把原文自动转给另一家服务。

## Docker Compose 启动

需要 Docker 和 Compose。首次构建需要访问容器镜像仓库和 raw.githubusercontent.com。

```sh
git clone https://github.com/Fracizz/text-translator.git
cd text-translator
docker compose up -d --build
```

打开 [http://localhost:18081](http://localhost:18081) 即可试用 Edge 或谷歌。停止服务用 `docker compose down`。

如需 HTTPS，把站点证书链和对应私钥分别放在 `tls/server.crt` 和 `tls/server.key`，再执行 `docker compose restart web`。默认 HTTPS 端口为 18443。也可以在反向代理上终止 TLS。

## OpenCode Go

1. 在可信的 HTTPS 站点点击右上角「配置 OpenCode Go」。
2. 填写已开通 Go 订阅的工作区 API Key，点击「获取可用模型」。列表只显示该工作区的 Go 对话模型。也可手动填写已启用的模型 ID。
3. 保存后选择翻译风格，支持通用、技术文档、商务、日常对话、学术和文学。显式选择相同的源语言与目标语言可润色原文。

Go 服务转发模型查询和翻译请求，不将密钥或原文写入数据库。默认只在当前页面保留密钥，勾选「在此浏览器记住密钥」后会写入 localStorage。请只在可信设备和可信部署上使用。免费引擎不会携带 OpenCode 密钥。

模型权限和额度由 OpenCode 管理。遇到模型禁用提示时，请刷新模型列表并更换模型。Go 主要面向编程智能体，请先阅读 [OpenCode Go 使用说明](https://opencode.ai/docs/console/go/)。本项目与上述服务商无隶属关系。

## 本地构建与测试

以下命令在 Node.js 26 和 Go 1.26 下验证。无需安装 npm 包或数据库。

```sh
node build.mjs
node --test free.test.mjs
go vet main.go
go build -o server main.go
./server
```

在项目根目录启动后打开 [http://localhost:8080](http://localhost:8080)。提供同名 TLS 文件后，程序还会监听 8443。

构建脚本根据 `upstream/` 中的语言和提示词生成 `web/prompt.js`，并从固定版本的 MIT 适配器读取 Google Translate Element 的公开浏览器标识，生成 `web/widget.js`。该标识对浏览器可见，请勿将个人密钥写入前端。离线构建可先下载 [traditional.ts](https://raw.githubusercontent.com/rockbenben/subtitle-translator/4e67c1ea80e394a009b8375130f36ce38c4fbf88/src/app/lib/translation/services/traditional.ts)，再执行 `TRANSLATOR_ADAPTER_FILE=/path/to/traditional.ts node build.mjs`。

## 许可与来源

本项目按 [GPL-3.0](LICENSE) 发布。2026-12-31 适配了中文界面、OpenCode Go 服务和多引擎切换。

- 语言列表及翻译提示词来自 [LanceMoe/openai-translator](https://github.com/LanceMoe/openai-translator/tree/00961fc5d741100fc9654f32d88d80df03799d03)，原始 TypeScript 文件保留在 `upstream/`。
- Edge 和谷歌翻译适配参考 [rockbenben/subtitle-translator v3.3.1](https://github.com/rockbenben/subtitle-translator/tree/v3.3.1)，保留了 [MIT 许可与版权声明](upstream/rockbenben-LICENSE)。
