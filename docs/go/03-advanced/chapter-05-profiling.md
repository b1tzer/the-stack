---
type: howto
level: advanced
---

# 性能剖析与优化

读完这一页，你能用 pprof 定位 CPU 热点、内存分配与 goroutine 泄漏，并避开基准测试的常见误判。前置知识：读完[测试](../02-language-core/chapter-08-testing.md)，会写 benchmark；了解[垃圾回收与内存分配](./chapter-02-gc-memory.md)的基本概念。

## 任务一：抓 CPU 热点

对基准测试输出 CPU profile：

```bash
go test -bench=. -cpuprofile=cpu.prof -count=3 ./...
```

`-count=3` 重复三轮让采样稳定。然后用 pprof 看热点：

```bash
go tool pprof -top cpu.prof
```

实测输出（词频统计基准）：

```txt
      flat  flat%   sum%        cum   cum%
     2.29s 56.40% 56.40%      2.29s 56.40%  runtime.kevent
     0.47s 11.58% 67.98%      0.63s 15.52%  strings.Fields
     0.29s  7.14% 75.12%      0.29s  7.14%  runtime.madvise
     0.23s  5.67% 80.79%      0.28s  6.90%  internal/runtime/maps.(*Map).putSlotSmallFastStr
```

读法：`flat` 是函数自身耗时，`cum` 是含它调用的函数的总耗时。本例 `runtime.kevent` 占 56% 是基准循环里的系统调用噪声，真实热点是 `strings.Fields`（切词）和 `mapassign`（写 map）。**先看 cum 列定位入口，再看 flat 列定位函数自身。**

`go tool pprof` 的两个进阶命令：

- `list 函数名`：逐行显示该函数的耗时分布，直接指向具体语句。
- `web`：生成火焰图（需要 graphviz）。火焰图自下而上是调用栈，横向宽度是耗时占比——宽度大的横向块就是热点。

## 任务二：看内存分配

`-memprofile` 输出堆 profile：

```bash
go test -bench=. -memprofile=mem.prof -benchmem ./...
go tool pprof -top mem.prof
```

内存 profile 的 `flat` 列是分配的字节数。两个不同视角：

- **`-alloc_space`（默认）**：按总分配量排序，找「分配最多」的路径——优化分配次数。
- **`-inuse_space`**：按当前存活量排序，找「持有最多」的路径——排查内存占用和泄漏。

配合[垃圾回收与内存分配](./chapter-02-gc-memory.md)的逃逸分析：热点分配行用 `-gcflags="-m"` 看是否逃逸，能避免进堆的变量收益最大。

## 任务三：查 goroutine 泄漏

程序跑一段时间后抓 goroutine profile：

```go
import _ "net/http/pprof"

// 或者程序中定时采样
pprof.Lookup("goroutine").WriteTo(os.Stdout, 1)
```

`go tool pprof` 打开后看 goroutine 计数按函数分组的结果：同一入口的阻塞 goroutine 数量持续上涨，就是泄漏点。对照[goroutine 与 channel](../02-language-core/chapter-04-goroutines-channels.md#goroutine-leak)的两种泄漏形态，检查这些 goroutine 卡在「发送」「接收」还是「锁等待」。

## 任务四：避开基准误判

基准数字极易自欺。四条防线：

**防编译器优化掉被测代码**。结果里 `0.2 ns/op` 且 allocs=0 时，多半是被优化没了。把结果「用掉」防止消除：

```go
var sink int

func BenchmarkCount(b *testing.B) {
    for i := 0; i < b.N; i++ {
        sink = expensive()
    }
}
```

**看 `-benchmem` 的 allocs/op**。分配次数比耗时更稳定、更有工程意义：耗时受 CPU 频率和负载噪声影响，分配次数只取决于代码路径。

**多次运行看方差**。`-count=3` 三轮输出：三轮数字接近（如 202.9 / 205.2 / 206.4 ns）才有结论价值；差距一个数量级说明环境噪声，先查负载。

**不用微基准指导架构决策**。纳秒级差异的胜负手可能是对齐、内联这类编译细节，换成另一台机器就反转。微基准用于「这个改动是否引入回归」，架构选择靠剖析真实负载。

## 误判清单

| 误判 | 实际 |
| :-- | :-- |
| 基准里 `flat` 最高的函数就是瓶颈 | 可能是采样噪声或循环外开销，先看 cum 与调用路径 |
| `0 ns/op` 说明快 | 大概率被测代码被编译器消除 |
| 一次 benchmark 就能定论 | 环境噪声可致数量级差异，必须多次运行 |
| pprof 抓不到就是没热点 | 采样有盲区；CPU profile 采样频率默认 100Hz，短命函数可能漏采 |
| 内存 profile 数字小就没问题 | 看错了视角：总分配小但 inuse 大照样占内存 |

## 读完本页后

你已经掌握 pprof 工作流与基准方法学。下一步读[设计哲学与惯用法](./chapter-06-design-philosophy.md)，收尾本路径——理解 Go 为什么长成这样。
