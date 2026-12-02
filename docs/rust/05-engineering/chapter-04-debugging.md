---
type: howto
level: intermediate
---

# 调试 Rust：dbg!、日志与调试器

读完这一页，你能用 `dbg!` 快速打印中间值、用结构化日志替代散落的 `println!`，并在需要时用调试器下断点。前置知识：写过 Rust 程序，遇到过需要定位运行时问题的场景。

## 1. dbg!：最轻量的调试手段

`dbg!` 宏打印表达式的位置、内容和结果，并返回原值——可以内联在表达式里：

```rust
fn main() {
    let factor = 2;
    let result = dbg!(factor * 21);
    println!("{result}");
}
```

输出（`dbg!` 默认写到 stderr，会带上文件位置）：

```txt
[src/main.rs:3:18] factor * 21 = 42
42
```

`dbg!` 不需要为变量单独写打印语句，也不需要 `{:?}` 格式化，还能插进方法链里观察中间值。排查「某个中间结果不对」时，它是第一个该用的工具。缺点是输出到 stderr、格式固定，不适合长期保留。

## 2. 结构化日志：生产环境的选择

`dbg!` 和 `println!` 是临时性的，生产代码需要结构化日志——按级别输出、带时间戳、能过滤。Rust 生态的事实标准是 `tracing`（异步友好）与 `log`（轻量门面）。以 `log` + `env_logger` 为例：

```toml
[dependencies]
log = "0.4"
env_logger = "0.11"
```

```rust
use log::{info, warn};

fn main() {
    env_logger::init();

    info!("服务启动");
    warn!("配置项缺失，使用默认值");
}
```

运行时通过环境变量控制输出级别：

```bash
RUST_LOG=info cargo run
```

预期输出：

```txt
[2026-12-01T08:00:00Z INFO  myapp] 服务启动
[2026-12-01T08:00:00Z WARN  myapp] 配置项缺失，使用默认值
```

`tracing` 提供更丰富的结构化字段和 span 追踪，适合异步程序和需要关联日志的场景。选择：不需要 trace/span 关联时用 `log` + `env_logger`，异步服务或需要按请求关联日志时用 `tracing` + `tracing-subscriber`。

## 3. 调试器：断点与调用栈

打印法覆盖不了「需要在运行时停下来看状态」的场景时，用调试器。Rust 与 C/C++ 共用底层调试器，macOS/Linux 上主要是 LLDB 与 GDB。

**前置条件：** debug 构建（默认）带调试信息，release 构建默认不带。调试时用 `cargo build`（不要 `--release`）。

**用 lldb 调试：**

```bash
cargo build
lldb target/debug/myapp
```

进入 lldb 后下断点并运行：

```txt
(lldb) breakpoint set --name main
(lldb) run
(lldb) bt          # 查看调用栈
(lldb) print variable_name
(lldb) next        # 单步执行
```

LLDB 是 macOS 的原生调试器；Linux 上 GDB 更常见，`rust-gdb` 命令为 GDB 加载了 Rust 类型美化。两者能力等价，选择取决于平台习惯。

**调试器在 Rust 里的常见局限：**

- 泛型单态化后函数名很长，断点名要用编译后的完整符号（可用 `breakpoint set --file src/main.rs --line 10` 按行号设）。
- 迭代器、闭包等抽象经过优化后，单步路径与源码不完全对应，release 构建尤其明显。
- 异步程序的断点停在状态机里，调用栈是 poll 链而非业务调用链——异步场景优先用日志和 tracing 而不是调试器。

因此多数 Rust 开发者的实际调试顺序是：`dbg!` → 日志 → 调试器。调试器用于前两者都定位不了的状态问题（如复杂数据结构的中间状态）。

## 4. 常见问题定位清单

| 现象 | 首选工具 |
| :-- | :-- |
| 某个中间计算结果不对 | `dbg!` 打印该表达式 |
| 线上服务行为异常、需要事后排查 | `tracing`/`log` 结构化日志 |
| 需要看某个时刻的完整内存状态 | 调试器断点 |
| panic 时看不到上下文 | 日志 + `RUST_BACKTRACE=1` 看调用栈 |
| 异步任务执行顺序不对 | tracing 的 span 关联日志 |

panic 时想看调用栈，运行前设置环境变量：

```bash
RUST_BACKTRACE=1 cargo run
```

panic 输出末尾会附带调用栈，直接指向出错位置。

读完这一页，你有了从打印到调试器的完整调试手段。写完代码、调完 bug，就该写测试把它们固定下来——下一章[测试工作流](./chapter-05-testing.md)讲单元、集成与文档测试。
