---
type: howto
level: basic
---

# 管理 target 目录与二进制体积

读完这一页，你能清理 `target/` 目录的冗余、给编译产物做体积优化，并理解为什么这些操作是安全的。前置知识：会使用 `cargo build`，理解编译产物与源码是两回事。

## 1. target 目录为什么大

`cargo build` 的所有中间产物都放在项目的 `target/` 目录：每个依赖的编译结果、每个 profile 的产物（`debug/`、`release/`）、增量编译缓存、依赖源码副本。一个普通项目编译几次后，`target/` 达到数 GB 很常见——这正是 2025 年调查里约 22% 开发者报告「磁盘占用大」的来源。

看它到底占了多少：

```bash
du -sh target
```

预期输出形如：

```txt
2.3G    target
```

注意两点：`target/` 是**纯构建产物**，删除后 `cargo build` 会重新生成，代价只是下次构建变慢；它不应提交进版本库（`Cargo` 项目通常在 `.gitignore` 里排除 `target/`）。

## 2. 清理

**彻底清理：**

```bash
cargo clean
```

删除整个 `target/` 目录。下次构建从零开始，适合「这个项目暂时不碰了」或「target 异常损坏」。

**保留依赖、只清本地产物：** 更精细的做法用 sccache 或手动删除，但 cargo 本身没有「只清本地 crate」的命令。折中是 `cargo clean -p <crate>` 只清理某个 crate 的产物。

**多个项目共享占用：** 每个项目的 `target/` 是独立的。同时维护十几个项目，磁盘压力成倍。两个做法：不用的项目 `cargo clean`；用 sccache 把跨项目的缓存集中到一处（见上一章）。

## 3. 减小二进制体积

编译出的可执行文件体积主要来自：依赖代码、单态化展开、调试信息（debug 构建）、未剥离的符号表。减小 `release` 产物的手段：

```toml
[profile.release]
opt-level = "z"      # 以体积为目标的优化（替代默认的 "3"）
lto = true           # 链接期优化，跨 crate 消除死代码
strip = true         # 剥离符号表
panic = "abort"      # panic 时直接终止，不生成 unwind 表
```

改完重新构建 `cargo build --release`，对比体积：

```bash
ls -lh target/release/your_binary
```

**每条手段的取舍：**

- `opt-level = "z"` 与 `"s"` 都是体积优化，`"z"` 更激进，运行速度可能略降。
- `lto = true` 明显减小体积，但显著增加链接耗时——只在最终发布时开。
- `strip = true` 去掉符号表，体积骤降，代价是崩溃时堆栈信息变少。
- `panic = "abort"` 省掉 unwind 机制，适合小工具和嵌入式；会失去 panic 展开栈的能力。

**先测后改。** 别一次性全开。逐个加、对比体积与构建时间，找到可接受的组合。对多数「发布一个小工具」的场景，`opt-level = "z"` + `strip = true` 已经能拿到主要收益。

## 4. 检查依赖膨胀

体积大有时是依赖树里混进了重复或意外的 crate：

```bash
cargo tree -d
```

列出重复出现的依赖（同名不同版本）。预期输出形如：

```txt
syn v1.0.109
└── ...
syn v2.0.100
└── ...
```

同名 crate 的多个版本会各自编译一份、各自占用体积。用 `cargo update -p <crate>` 或升级依赖来收敛版本，或 `cargo tree -i <crate>` 反向追查是谁引入的。

## 5. 日常习惯

- 磁盘紧张时先 `cargo clean`，这是最快、最安全的回收手段。
- `target/` 大小与源码无关，别因为它大而担心「哪里泄漏了」——它是缓存，不是 bug。
- 发布产物追求小体积时，用第 3 节的 release 配置，而不是精简功能。

读完这一页，你能控制编译产物的磁盘占用。编译之外，写出能定位问题的代码同样重要——下一章[调试 Rust](./chapter-04-debugging.md)讲调试工具的选择。
