---
type: reference
level: intermediate
---

# Cargo 配置参考

本页汇集 `Cargo.toml` 的常用配置段与 `cargo` 常用命令，供快速查阅。读完这一页，要找某个配置项或命令时，你知道到哪一段定位。版本基准 Rust 1.88。

## Cargo.toml 常用段

```toml
[package]
name = "myapp"
version = "0.1.0"
edition = "2024"

[dependencies]
tokio = { version = "1", features = ["full"] }
serde = "1"

[dev-dependencies]
# 仅测试时使用的依赖

[build-dependencies]
# 构建脚本使用的依赖

[profile.dev]
opt-level = 0                # 开发构建优化等级（0~3、s、z；默认即 0）
[profile.dev.package."*"]
opt-level = 3                # 依赖单独优化（非默认，需手动添加）

[profile.release]
opt-level = "z"              # 体积优先（默认为 3）
lto = true                   # 链接期优化（默认关）
strip = true                 # 剥离符号（默认关）
panic = "abort"              # panic 直接终止（默认 "unwind"）

[workspace]
members = ["core", "web"]    # workspace 成员

[features]
default = ["std"]
full = ["std", "async"]      # 特性开关
```

## 依赖版本语义

| 写法 | 含义 |
| :-- | :-- |
| `"1.2.3"` | 允许 `1.2.3` ~ `<2.0.0`（caret 要求） |
| `"^1.2.3"` | 同上，显式 caret |
| `"~1.2.3"` | 允许 `1.2.3` ~ `<1.3.0` |
| `"=1.2.3"` | 锁定精确版本 |
| `{ git = "..." }` | 从 git 仓库取依赖 |
| `{ path = "../core" }` | 本地路径依赖 |

`Cargo.lock` 记录实际解析出的精确版本，应用项目应提交它保证构建一致；库项目通常不提交（由使用方解析）。

## 常用命令

| 命令 | 作用 |
| :-- | :-- |
| `cargo build` | 编译（debug 构建） |
| `cargo build --release` | 编译（release 构建） |
| `cargo run` | 编译并运行 |
| `cargo check` | 只做类型检查，不产码 |
| `cargo test` | 运行测试 |
| `cargo add <crate>` | 添加依赖 |
| `cargo remove <crate>` | 移除依赖 |
| `cargo update` | 更新依赖到允许的最新版本 |
| `cargo tree` | 查看依赖树 |
| `cargo tree -d` | 查看重复依赖 |
| `cargo clean` | 清理 `target/` |
| `cargo doc --open` | 生成并打开文档 |
| `cargo build --timings` | 生成构建耗时报告 |

## .cargo/config.toml（项目或全局配置）

```toml
[build]
target-dir = "target"        # 产物目录（默认 target）
# jobs = 8                  # 并行编译任务数（默认为 CPU 逻辑核心数）
rustc-wrapper = "sccache"    # 编译器包装（缓存，需先安装 sccache）

[target.x86_64-unknown-linux-gnu]
linker = "clang"             # 指定链接器
rustflags = ["-C", "link-arg=-fuse-ld=mold"]
```

全局配置位于 `~/.cargo/config.toml`，项目配置位于项目内 `.cargo/config.toml`，后者优先。

## 相关页面

- 加速编译的具体操作见[加速编译的可行手段](../05-engineering/chapter-02-speed-up.md)。
- 减小二进制体积见[管理 target 目录与二进制体积](../05-engineering/chapter-03-disk-usage.md)。
- 依赖引入与模块组织见[模块、Crate 与可见性](../02-language-core/chapter-08-modules.md)。

读完这一页，Cargo 的常用配置与命令有了速查入口；某个配置具体怎么选，按上面的相关页面去看对应的操作页。
