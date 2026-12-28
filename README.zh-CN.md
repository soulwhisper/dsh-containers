# DeepSeek Harness Containers

[English](README.md) | 简体中文 · [使用文档](docs/index.md) · [发布记录](https://github.com/soulwhisper/dsh-containers/releases)

通过自己的 HTTPS 反向代理，在浏览器中使用 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)。需要可定制的智能体工作区，选 **Web**；需要原生酒馆功能，选 **Tavern**。只想用密码登录时，由代理验证密码，无需部署身份提供商。

> [!WARNING]
> **一个实例只有一个共享所有者。** 获准访问的人共享会话、文件、工具和模型凭据。需要隔离时请分别部署实例。不要直接对外开放 DSH 的 `3080` 端口。

## 选择镜像

| 镜像（前缀 `ghcr.io/soulwhisper/`） | 当前源码版本 | 适用场景 |
| --- | --- | --- |
| [dsh-web](docker/web/) | `0.4.0-rc.1-r1` | 插件市场、可卸载的 [Web 插件](docker/web/profile/bundles.json)、持久化 Mnemon 记忆，以及可选的 Caveman 和 RTK 技能 |
| [dsh-tavern](docker/tavern/) | `3.7-preview.98203e50` | 固定版本的酒馆工作区，管理器保护素材库、舞台、语音合成等原生组件 |

两者共用 DSH `0.4.0-rc.1`。Tavern 跟踪[上游 main](https://github.com/flizzywine/dsh-tavern/commit/98203e5019c03c1979842134d690c01fd9fdee23) 中**经审核且兼容 DSH 0.4 的最新提交**，并非上游 `v3.7` 正式版。构建只拉取固定的完整 SHA，不直接拉取浮动分支。上述版本是源码中的构建目标，不代表已经发布或通过安全审计。

两个镜像独立发版，均在原生 `linux/amd64` 和 `linux/arm64` 上构建。部署前核对发布记录，使用已验证的多架构索引 `ghcr.io/soulwhisper/dsh-<目标>@sha256:<摘要>`。不提供 `latest` 镜像。

## 通过 HTTPS 接入

1. **选择认证方式。** 密码登录使用 [Caddy `basic_auth`](docs/forward-auth.md#caddy-basic_auth-as-an-edge)；单点登录或多因素认证使用 [Authentik 或 Authelia](docs/forward-auth.md#edge-examples)。代理必须验证每次 HTTP 请求和 WebSocket 升级，移除客户端凭据并覆盖身份头。
2. **配置应用。** 按 [Compose 或 Kubernetes 部署指南](docs/deploy.md)绑定容器或 Pod 的具体私网 IP。只允许代理连接后端，可信 CIDR 填后端实际看到的代理 TCP 地址。身份验证失败时拒绝请求，不回退到 DSH 本地密码、启动令牌或二维码登录。
3. **隔离存储。** 每个实例使用独立卷，以 `1000:1000` 运行，根文件系统只读。同一个数据目录只允许一个写入进程。对 `/data` 和 `/workspace` 做同一时间点的加密备份，别遗漏 `/data/memory`。`/cache`、`/logs`、`/backups` 和 `/tmp` 不属于恢复数据。
4. **验证访问。** 先检查[本地就绪状态](docs/forward-auth.md#readiness)，再打开不带令牌的 HTTPS 地址，确认认证后的 WebSocket 可以连接。模型凭据需另行配置；默认关闭会话日志上传和自动凭据引导。

已有实例升级前请阅读[升级与回滚](docs/operations.md)和[数据布局](docs/data-layout.md)。仅切回旧镜像无法撤销数据迁移。

## 构建与维护

从仓库根目录构建，分别使用 [Web Dockerfile](docker/web/Dockerfile) 和 [Tavern Dockerfile](docker/tavern/Dockerfile)。两个镜像各自维护运行时和配置。只有 Tavern 提交运行时和配置的两份锁文件；Web 以发布镜像的摘要确定实际依赖版本。

详见[架构与目录](docs/architecture.md)、[构建与发布](docs/build.md)和[上游补丁](docs/patches.md)。影响镜像的 PR 会触发原生构建和浏览器测试，不会发布分支镜像。

## 许可与源码

本项目原创代码使用 [Apache-2.0](LICENSE)，上游许可声明见 [NOTICE](NOTICE)。Tavern 使用 **AGPL-3.0-only**。请向用户明确提供需要认证的 `/distribution/source.tar.gz` 下载入口，保留[对应源码与构建方式](docs/source-build.md)，并遵守[许可要求](docs/regulations.md)。
