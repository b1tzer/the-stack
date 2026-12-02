---
type: howto
level: basic
---

# 安装与配置：rustup、Cargo 与编辑器

读完这一页，你装好了 Rust 工具链和一个能提供补全与报错的编辑器，并创建了第一个项目。前置知识：会用终端的常见命令，知道 `PATH` 环境变量是什么。

## 1. 安装 rustup

Rust 官方推荐用 **rustup** 管理工具链。它负责安装、更新和切换 `rustc` 与 `cargo`，本专题的内容也以 rustup 安装的工具链为准。

在终端执行：

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

安装脚本会询问安装选项，直接回车选择默认值即可。脚本完成后，终端会提示你执行下面的命令让当前 shell 生效：

```bash
source "$HOME/.cargo/env"
```

`$HOME/.cargo/env` 是一个环境变量脚本，它会保证 `~/.cargo/bin` 下的可执行文件在 `PATH` 中。重新打开终端后，rustup 的安装脚本通常已经把加载命令写进了 shell 配置（如 `~/.zshrc`、`~/.bashrc`），之后无需重复执行。

Windows 用户从 <https://rustup.rs> 下载 rustup-init 安装程序。安装前需要先安装 Microsoft C++ Build Tools（包含 MSVC 链接器），安装程序检测到缺失时会给出提示。

## 2. 验证安装

打开新终端，执行：

```bash
rustc --version
cargo --version
```

预期输出形如（版本号随你的安装时间变化）：

```txt
rustc 1.94.0 (4a4ef493e 2026-03-02)
cargo 1.94.0 (85eff7c80 2026-01-15)
```

- `rustc` 是编译器，日常开发不直接调用它，`cargo` 会代为调用。
- `cargo` 是构建工具与包管理器，负责编译、运行测试、拉取依赖。

本专题基线是 **Rust 1.88+**。如果版本号小于 1.88，执行 `rustup update stable` 升级，再重复上面的验证。

**失败信号与回退：**

| 现象 | 原因 | 处理 |
| :-- | :-- | :-- |
| `command not found: rustc` | `~/.cargo/bin` 不在 `PATH` | 执行 `source "$HOME/.cargo/env"`；若新终端仍失效，检查 shell 配置文件是否包含 `source "$HOME/.cargo/env"` |
| 安装脚本下载失败或超时 | 网络无法访问 Rust 官方服务器 | 见第 4 节配置镜像 |
| `rustc --version` 能执行但构建报链接器错误 | Linux 缺少链接器或 C 库 | 安装 `build-essential`（Debian/Ubuntu）或 `gcc` |

## 3. 配置编辑器

语言核心的 02 系列不要求编辑器，但一个能即时报错的编辑器能显著降低学习成本。Rust 生态的编辑器支持由 **rust-analyzer** 提供，它负责补全、跳转定义和实时显示编译错误。

- **VS Code**：安装插件市场里的 `rust-analyzer` 扩展。打开任意 `.rs` 文件或 Cargo 项目即可生效。
- **其他编辑器**（Neovim、Emacs、Zed 等）：各自有 rust-analyzer 集成方式，参考 rust-analyzer 官方文档的安装章节。

rust-analyzer 优先通过 `rustup` 找工具链，因此在装编辑器扩展前先完成第 1、2 节。

## 4. 网络受限时的镜像配置

如果你所在网络访问 Rust 官方服务器（`static.rust-lang.org`、`crates.io`）缓慢或不稳定，可以改用社区镜像。以下以 **rsproxy 镜像**（rsproxy.cn）为例，配置前请以其站点的当前文档为准，镜像服务的可用性由第三方维护：

安装或更新工具链时，先设置两个环境变量再执行 rustup 命令：

```bash
export RUSTUP_DIST_SERVER=https://rsproxy.cn
export RUSTUP_UPDATE_ROOT=https://rsproxy.cn/rustup
```

之后 `rustup install` 和 `rustup update` 都会走镜像。

Cargo 拉取依赖走 crates.io，需要单独配置。在 `~/.cargo/config.toml` 中写入：

```toml
[source.crates-io]
replace-with = 'rsproxy-sparse'
[source.rsproxy-sparse]
registry = "sparse+https://rsproxy.cn/index/"
```

配置后 `cargo build` 拉取依赖时会走镜像。恢复官方源需要分别回退：删除 `~/.cargo/config.toml` 中的镜像配置；如果当前终端 `export` 过上面两个环境变量，执行 `unset RUSTUP_DIST_SERVER RUSTUP_UPDATE_ROOT` 或直接重开终端。

**失败信号：** 如果配置镜像后 `cargo build` 报「failed to fetch」或长时间无进度，先确认镜像站是否仍然可用，再回退到官方源排查网络。

## 5. 创建第一个项目

用 `cargo new` 创建项目：

```bash
cargo new hello-rust
cd hello-rust
```

这个命令创建了一个目录，包含 `Cargo.toml` 和 `src/main.rs`。`Cargo.toml` 是项目清单文件，声明包名、版本和使用的 Rust edition。打开它，确认 `edition` 是 `"2024"`：

```toml
[package]
name = "hello-rust"
version = "0.1.0"
edition = "2024"

[dependencies]
```

再执行 `cargo run`：

```bash
cargo run
```

预期输出末尾是 `Hello, world!`。这说明工具链、项目结构和构建流程全部正常。

读完这一页，你的环境已经就绪。下一步跟着[第一个项目](./chapter-04-first-project.md)写一个真正需要输入、判断和循环的程序。
