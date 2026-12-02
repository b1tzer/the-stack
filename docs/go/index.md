# Go 知识库

这套内容面向已经会写程序、想学 Go 的开发者。它不解释什么是变量、循环或函数调用，而是直接回答两个问题：Go 的机制为什么这样设计，以及用 Go 写程序时你会卡在哪里。入门路径以任务驱动，页面里每一步都有可运行、可验证的代码和预期输出。

本专题统一使用 **Go 1.22+**。文中涉及 Go 1.22 前后的语义差异时会显式标注版本；所有示例都是完整可运行的，直接按页面步骤执行即可。

## 内容地图

- **[01 入门路径](./01-getting-started/chapter-01-why-go.md)**：Go 要解决的问题与学习地图、环境安装与第一个程序、语法骨架、slice/map/struct、函数与错误处理，最后组装出一个完整的命令行工具。
- **[02 核心路径](./02-language-core/chapter-01-methods-interfaces.md)**：方法、接口与类型系统；slice/map 底层行为；错误处理惯用法；goroutine 与 channel；共享变量与 sync 包；Context；模块与依赖管理；测试；标准库实战。
- **[03 进阶路径](./03-advanced/chapter-01-gmp-scheduler.md)**：GMP 调度器；垃圾回收与内存分配；内存模型；接口与反射的底层实现；性能剖析；设计哲学与惯用法。
- **参考手册**：[常见陷阱速查](./reference/common-pitfalls.md)、[工具链速查](./reference/toolchain.md)。

## 入口 A：按学习顺序读

适合第一次接触 Go：

1. 读[为什么学 Go](./01-getting-started/chapter-01-why-go.md)，确认这门语言和你的目标匹配，并了解整条学习路径。
2. 按[安装与第一个程序](./01-getting-started/chapter-02-installation.md)装好工具链，跑通 Hello World。
3. 沿[语法骨架](./01-getting-started/chapter-03-language-basics.md)与[复合类型](./01-getting-started/chapter-04-composite-types.md)读完，掌握组织数据的基本方式。
4. 读[函数与错误处理](./01-getting-started/chapter-05-functions-errors.md)，从第一行代码起就按 Go 的约定处理错误。
5. 用[入门收尾项目](./01-getting-started/chapter-06-first-cli.md)把前面的知识组装成一个完整工具。
6. 沿 02 核心路径继续：[方法、接口与类型系统](./02-language-core/chapter-01-methods-interfaces.md) → [slice 与 map 的底层行为](./02-language-core/chapter-02-slice-map-internals.md) → [错误处理惯用法](./02-language-core/chapter-03-error-handling.md) → [goroutine 与 channel](./02-language-core/chapter-04-goroutines-channels.md) → [共享变量与 sync 包](./02-language-core/chapter-05-shared-variables-sync.md) → [Context](./02-language-core/chapter-06-context.md) → [模块与依赖管理](./02-language-core/chapter-07-modules.md) → [测试](./02-language-core/chapter-08-testing.md) → [标准库实战](./02-language-core/chapter-09-stdlib.md)。
7. 需要理解运行时机制时沿 03 进阶路径读：[GMP 调度器](./03-advanced/chapter-01-gmp-scheduler.md) → [垃圾回收与内存分配](./03-advanced/chapter-02-gc-memory.md) → [内存模型](./03-advanced/chapter-03-memory-model.md) → [接口与反射的底层实现](./03-advanced/chapter-04-interface-reflection.md) → [性能剖析](./03-advanced/chapter-05-profiling.md) → [设计哲学](./03-advanced/chapter-06-design-philosophy.md)。

## 入口 B：按问题查找

适合已经入门、被具体问题卡住的读者：

| 你遇到的问题 | 先去的入口 |
| :-- | :-- |
| 不知道 Go 值不值得学、学习顺序怎么排 | [为什么学 Go](./01-getting-started/chapter-01-why-go.md) |
| `go` 命令找不到、程序跑不起来 | [安装与第一个程序](./01-getting-started/chapter-02-installation.md) |
| `:=` 和 `var` 分不清、类型转换总报错 | [语法骨架](./01-getting-started/chapter-03-language-basics.md) |
| slice 改一个元素另一个也跟着变、map 写入 panic | [复合类型](./01-getting-started/chapter-04-composite-types.md) |
| 函数怎么返回错误、`if err != nil` 是什么意思 | [函数与错误处理](./01-getting-started/chapter-05-functions-errors.md) |
| 怎么把零散的语法组装成能用的工具 | [入门收尾项目](./01-getting-started/chapter-06-first-cli.md) |
| 值接收者和指针接收者怎么选、接口判断 `== nil` 失灵 | [方法、接口与类型系统](./02-language-core/chapter-01-methods-interfaces.md) |
| `append` 改了「别人的」数据、大数组被小切片拖住 | [slice 与 map 的底层行为](./02-language-core/chapter-02-slice-map-internals.md) |
| `errors.Is` 判断失效、panic 和 error 怎么选 | [错误处理惯用法](./02-language-core/chapter-03-error-handling.md) |
| 想并发加速程序、channel 关闭报 panic、goroutine 停不下来 | [goroutine 与 channel](./02-language-core/chapter-04-goroutines-channels.md) |
| 共享变量被并发改坏、锁不会用、想检测数据竞争 | [共享变量与 sync 包](./02-language-core/chapter-05-shared-variables-sync.md) |
| 请求怎么设超时、怎么取消进行中的任务 | [Context](./02-language-core/chapter-06-context.md) |
| 依赖拉不下来、go.sum 报错、本地模块怎么联调 | [模块与依赖管理](./02-language-core/chapter-07-modules.md) |
| 想给代码写测试、看覆盖率、测性能 | [测试](./02-language-core/chapter-08-testing.md) |
| 文件/JSON/HTTP/时间/日志的惯用写法 | [标准库实战](./02-language-core/chapter-09-stdlib.md) |
| 想搞懂 goroutine 怎么调度、为什么 CPU 跑不满 | [GMP 调度器](./03-advanced/chapter-01-gmp-scheduler.md) |
| 想搞懂 GC 什么时候跑、怎么调 GOGC、排查内存泄漏 | [垃圾回收与内存分配](./03-advanced/chapter-02-gc-memory.md) |
| 想搞懂什么算数据竞争、race detector 为什么有时查不出 | [内存模型](./03-advanced/chapter-03-memory-model.md) |
| 想搞懂接口值的内存结构、反射与 struct tag 的原理 | [接口与反射的底层实现](./03-advanced/chapter-04-interface-reflection.md) |
| 程序慢、内存涨，想用 pprof 定位 | [性能剖析与优化](./03-advanced/chapter-05-profiling.md) |
| 想理解 Go 为什么没有异常/继承/三元运算符 | [设计哲学与惯用法](./03-advanced/chapter-06-design-philosophy.md) |
| 查 go 命令、环境变量、调试工具的用法 | [工具链速查](./reference/toolchain.md) |
| 踩了坑想查「这是不是已知问题」 | [常见陷阱速查](./reference/common-pitfalls.md) |

## 内容边界

- 入门路径解释 Go 语言本身的机制与写法，示例只用标准库，不引入第三方依赖。
- 核心路径与进阶路径的规划见[内容规划](./planning.md)；在相应页面发布前，本专题不承诺覆盖 Web 框架（Gin 等）、微服务与数据库接入的深入实践。
