# Rust 知识库

这套内容面向已经系统性学过计算机、会写程序的开发者。它不解释什么是变量、函数或栈帧，而是直接回答两个问题：Rust 的机制为什么这样设计，以及用 Rust 写程序时你会卡在哪里。页面以原理讲解为主，同时保留可执行、可验证的代码示例。

本专题统一使用 **Rust 1.88+ 与 Edition 2024**。`cargo new` 生成的新项目默认使用 2024 edition；文中所有示例都以此为准编译验证。

## 内容地图

- **[01 入门与导览](./01-getting-started/chapter-01-why-rust.md)**：Rust 要解决的问题与代价、学习地图、环境安装，以及第一个可运行的项目。
- **[02 语言核心](./02-language-core/chapter-01-types.md)**：类型与变量、所有权与借用、结构体与枚举、泛型与 Trait、集合、错误处理、模块，以及闭包与迭代器。
- **[03 类型与所有权深入](./03-types-ownership-deep/chapter-01-lifetimes.md)**：生命周期、智能指针、Trait 对象、线程并发、unsafe 与 FFI、宏。
- **[04 异步 Rust](./04-async/chapter-01-future-model.md)**：Future 执行模型、Send 约束、Pin、取消安全、Tokio 运行时与异步生态。
- **[05 工程实践](./05-engineering/chapter-01-compile-time.md)**：编译性能、磁盘管理、调试、测试与编译器错误。
- **[06 实战项目](./06-projects/chapter-01-cli-tool.md)**：命令行工具、同步 HTTP 服务、异步 HTTP 服务三个贯穿项目。
- **[参考手册](./reference/std-types.md)**：标准库类型速查、常见编译错误索引、Cargo 配置参考。

## 入口 A：按学习顺序读

适合第一次接触 Rust，从环境到语言核心逐步推进：

1. 读「为什么学 Rust」，确认这门语言和你的目标匹配。
2. 读「Rust 学习地图」，了解整体结构和难点分布。
3. 按「安装与配置」装好工具链，跑通「第一个项目」。
4. 沿 02 语言核心的顺序读完，所有权与借用两章是后续一切的基础。
5. 进入 03 系列掌握生命周期、智能指针与线程并发。
6. 需要异步编程时读 04 异步 Rust 系列，它的前置是 03 的线程并发一章。
7. 用 06 实战项目把所学组装成完整程序；05 工程实践按需查阅，解决项目变大后的编译、调试、测试问题。

## 入口 B：按问题查找

适合已经入门、被具体问题卡住的读者：

| 你遇到的问题 | 先去的入口 |
| :-- | :-- |
| 编译器反复报借用错误，改不动 | [所有权与移动语义](./02-language-core/chapter-02-ownership.md)、[引用与借用](./02-language-core/chapter-03-borrowing.md) |
| `String` 和 `&str` 分不清、到处报类型不匹配 | [集合与切片](./02-language-core/chapter-06-collections.md) |
| `Result`、`Option`、`?` 与 `unwrap` 的选择 | [错误处理](./02-language-core/chapter-07-error-handling.md) |
| 不知道代码该放进哪个文件、`pub` 和 `use` 怎么组织 | [模块、Crate 与可见性](./02-language-core/chapter-08-modules.md) |
| 想要闭包存进变量却不知道怎么声明类型 | [闭包与迭代器](./02-language-core/chapter-09-closures-iterators.md) |
| 返回引用的函数报生命周期错误 | [生命周期](./03-types-ownership-deep/chapter-01-lifetimes.md) |
| 报「future cannot be sent between threads safely」 | [跨 await 的 Send 约束](./04-async/chapter-02-send-across-await.md) |
| `select!` 里消息莫名丢失 | [取消安全](./04-async/chapter-04-cancellation.md) |

## 内容边界

- 本专题解释 Rust 语言本身的机制、使用方式与工程实践，示例以标准库为主，只引入必要的第三方 crate（tokio 等）并说明理由。
- 与具体业务框架（axum、sqlx 等 Web/数据库框架）相关的深入实践不属于本专题范围，仅在相关页面给出方向。
- 涉及 C/C++ 互操作的完整 FFI 工程、操作系统与嵌入式开发不属于本专题范围。
