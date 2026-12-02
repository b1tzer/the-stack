---
type: explanation
level: advanced
---

# GMP 调度器：goroutine 如何被调度

读完这一页，你理解了 Go 调度器的三个角色 G、M、P 及其协作方式，能回答「goroutine 为什么便宜」「阻塞时发生了什么」「为什么 CPU 跑不满」。前置知识：读完[goroutine 与 channel](../02-language-core/chapter-04-goroutines-channels.md)，会写并发程序。

本页描述以 Go 1.27.4 的 runtime 源码为准（`src/runtime/proc.go`、`src/runtime/stack.go`），并标注了历史版本差异。

## 1. 三个角色

| 角色 | 全称 | 是什么 |
| :-- | :-- | :-- |
| G | goroutine | 用户代码的执行单位，包含栈、程序计数器、状态（运行/等待/可运行） |
| M | machine | 操作系统线程，Go 代码最终由 M 在 CPU 上执行 |
| P | processor | 逻辑处理器，持有可运行 G 的本地队列；数量由 `GOMAXPROCS` 决定，默认等于 CPU 核数 |

关键关系：**M 必须绑定一个 P 才能执行用户代码**，P 的本地队列是调度热点。

```text
goroutine(G) ──排队──> P 的本地运行队列 ──出队──> 绑定 P 的 M 上执行
```

一个 goroutine 的初始栈只有 2 KB（`runtime/stack.go` 中 `stackMin = 2048`），按需增长。这就是「开一百万个 goroutine 可行」的来源：一百万个 2 KB 初始栈约 2 GB 虚拟地址空间，而线程的默认栈通常以 MB 计。goroutine 的创建只是分配栈、登记到队列，远快于内核线程的创建。

## 2. 调度循环

M 绑定 P 后进入循环：从 P 的本地队列取一个可运行 G，执行；G 让出（阻塞、时间片到、主动让出）时回到队列末尾，取下一个。队列的粒度是 goroutine 而不是函数，所以「跑完一个 goroutine 再跑下一个」是错觉——切换发生在任意安全点。

三个让出时机：

1. **同步阻塞**（channel 收发、锁等待）：G 挂起，M 直接取下一个 G，不占用线程。
2. **异步系统调用**（网络 I/O）：G 挂到 netpoller，M 继续跑别的 G；系统调用就绪后 G 被重新放回可运行队列。netpoller 是 epoll/kqueue 之上的统一抽象。
3. **同步系统调用**（文件 I/O、`syscall`）：无法异步化时，M 会被阻塞，但 P 不陪它等——**P 与 M 解绑**，另找空闲 M 绑定继续调度；空闲 M 不够就新建。这是 Go 能同时跑阻塞系统调用而不整体卡死的原因。

**抢占**：早期 Go 只在函数调用处检查抢占，一个死循环不带函数调用会让整个 P 卡住。Go 1.14 起基于信号的异步抢占，在任何安全点都可以打断执行中的 G。现代 Go 版本不再有「单 goroutine 死循环卡死其他 goroutine」的问题。

## 3. work stealing

P 的本地队列空了，会从其他 P 的队列尾部「偷」一半可运行 G。新 goroutine 放入本地队列、且 P 之间尽量避免共享锁，这两点把调度开销压到纳秒级，不需要每次调度都上全局锁。

## 4. 常见问题的调度器解释

**「为什么 goroutine 跑起来比线程快」**：创建成本低（2 KB 栈 + 队列登记）是表面；更本质的是**用户态调度**——goroutine 的切换是函数级别的保存/恢复，不进出内核。线程切换需要陷入内核、换地址空间相关状态，每次微秒级；goroutine 切换是纳秒级。

**「为什么 CPU 跑不满」**：三种典型原因，都在调度器层面可解释：

- 代码里有大量同步阻塞（锁竞争、channel 等待），可运行 G 太少，P 空转。用 pprof 的 goroutine profile 能看到大量 G 阻塞在同一点。
- `GOMAXPROCS` 被显式调小，或容器里 CPU 配额被 runtime 误判（老版本用物理核数初始化，需要 `runtime.GOMAXPROCS` 或 Uber 的 automaxprocs 修正——Go 1.25 起容器感知默认开启，本版本范围外不展开）。
- 异步系统调用占大头但没到瓶颈：netpoller 在等内核，CPU 本来就该空。

**「一个 G 阻塞会拖垮整个 P 吗」**：不会。同步阻塞的 G 挂起后 M 立刻取下一个 G；同步系统调用时 P 解绑另找 M。P 是调度资源，不是执行资源。

## 5. 验证实验

观察 GOMAXPROCS 对并发的影响：

```go
runtime.GOMAXPROCS(1) // 单 P：所有 goroutine 排队，真并发消失
```

或者用 `go run` 直接观察默认值：

```go
fmt.Println(runtime.GOMAXPROCS(0)) // 0 表示查询，不修改
```

预期输出等于 CPU 核数。把并发程序（如[共享变量与 sync 包](../02-language-core/chapter-05-shared-variables-sync.md)的计数器）在 `GOMAXPROCS(1)` 下跑，仍然正确但吞吐下降——这说明调度的正确性不依赖 P 的数量，P 只决定并行度。

## 读完本页后

你已经建立 GMP 的心智模型。下一步读[垃圾回收与内存分配](./chapter-02-gc-memory.md)，理解 Go 如何在并发标记下保持低停顿。
