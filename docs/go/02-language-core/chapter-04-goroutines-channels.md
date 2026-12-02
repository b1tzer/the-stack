---
type: tutorial
level: intermediate
---

# goroutine 与 channel：用通信共享内存

读完这一页，你能用 goroutine 启动并发任务、用 channel 在任务间传递数据、用 select 做超时控制，并知道 goroutine 泄漏与 channel 关闭 panic 的失败信号和规避方式。前置知识：完成[入门路径](../01-getting-started/chapter-06-first-cli.md)，会写函数、错误处理和 `http.Client`。

## 1. goroutine：轻量并发执行

在函数调用前加 `go`，函数就在新的 goroutine 里并发执行：

```go
go check(url)
```

两个立即要记住的行为：

- **主 goroutine 退出，整个进程结束**，所有还在跑的 goroutine 被直接终止。等待其他 goroutine 完成是调用方的责任。
- goroutine 的启动成本是几 KB 栈内存，按需增长，一台机器上跑成千上万个 goroutine 很常见。

等待的标准工具是 `sync.WaitGroup`：`Add` 登记任务数，每个任务结束时 `Done`，主流程 `Wait` 阻塞直到清零。

## 2. channel：goroutine 之间的管道

`make(chan T)` 创建传递类型 `T` 的 channel。发送 `ch <- v`，接收 `v := <-ch`。

channel 分有缓冲和无缓冲，区别在阻塞时机：

- **无缓冲** channel：发送方阻塞，直到有接收方准备好接收——发送与接收是同步的握手。
- **有缓冲** channel：容量未满时发送立即返回；缓冲满了发送方阻塞，空了接收方阻塞。

```go
unbuf := make(chan string)
go func() {
    unbuf <- "无缓冲：发送必须等接收者"
}()
fmt.Println(<-unbuf)

buf := make(chan string, 1)
buf <- "有缓冲：容量未满时发送立即返回"
fmt.Println(<-buf)
```

预期输出两行文本。goroutine 并发编程的核心心智模型是 Go 社区流传的一句话：**不要通过共享内存来通信，通过通信来共享内存**——数据从一个 goroutine 交给另一个，靠 channel 传递而不是靠共享变量加锁。共享变量那一套在后续的「共享变量与 sync 包」页（规划中）展开。

## 3. 并发化 httpcheck

把入门路径的 `httpcheck` 并发化：多个 URL 同时检查，结果经 channel 回收。完整代码：

```go
package main

import (
    "fmt"
    "net/http"
    "time"
)

type result struct {
    url    string
    status int
    ms     int64
    err    error
}

func check(url string, results chan<- result) {
    start := time.Now()
    resp, err := http.Get(url)
    if err != nil {
        results <- result{url: url, err: err}
        return
    }
    defer resp.Body.Close()
    results <- result{
        url:    url,
        status: resp.StatusCode,
        ms:     time.Since(start).Milliseconds(),
    }
}

func main() {
    urls := []string{
        "https://go.dev",
        "https://example.com",
        "https://no-such-host-xyz.invalid",
    }

    results := make(chan result, len(urls))

    start := time.Now()
    for _, url := range urls {
        go check(url, results)
    }

    for i := 0; i < len(urls); i++ {
        r := <-results
        if r.err != nil {
            fmt.Printf("%s 失败: %v\n", r.url, r.err)
        } else {
            fmt.Printf("%d\t%dms\t%s\n", r.status, r.ms, r.url)
        }
    }
    fmt.Printf("总耗时: %dms\n", time.Since(start).Milliseconds())
}
```

一次实测输出：

```txt
https://no-such-host-xyz.invalid 失败: Get "https://no-such-host-xyz.invalid": dial tcp: lookup no-such-host-xyz.invalid: no such host
200	1272ms	https://example.com
200	1497ms	https://go.dev
总耗时: 1497ms
```

两个细节：

- `results` 的缓冲容量是 `len(urls)`，每个 goroutine 的发送都不会阻塞——它们不用等接收者就位。无缓冲 channel 则相反：第 3 节注释过的「同步握手」在这里表现为 goroutine 逐个等待主循环接收，仍正确但顺序被强行串行。
- 主循环恰好接收 `len(urls)` 次，接收数等于发送数，程序在最后一个结果到达后退出。行顺序不固定，取决于哪个请求先完成。
- 总耗时约等于最慢的请求，而不是三个请求之和——这就是并发的收益。

## 4. select：多路等待

一个 goroutine 同时等待多个 channel 时用 `select`：

```go
func slowResult() <-chan string {
    ch := make(chan string)
    go func() {
        time.Sleep(300 * time.Millisecond)
        ch <- "慢任务结果"
    }()
    return ch
}

select {
case v := <-slowResult():
    fmt.Println("收到：", v)
case <-time.After(100 * time.Millisecond):
    fmt.Println("超时，不再等待")
}
```

预期输出 `超时，不再等待`：`time.After` 在 100ms 后向返回的 channel 发送时间值，`select` 选中先就绪的分支。这是 Go 做超时控制的标准模式，不需要手动计时器。

`select` 的三个规则：

- 多个 case 同时就绪时**随机**选一个，不按书写顺序。
- `default` 分支让 select 变成非阻塞检查：所有 case 都没就绪时立即执行 default。
- 没有任何 case 就绪且没有 default 时，select 永久阻塞。

## 5. 关闭 channel

关闭用 `close(ch)`，接收方可以用两种方式感知关闭：

```go
ch := make(chan int, 2)
ch <- 1
ch <- 2
close(ch)

for v := range ch { // range 收完缓冲后自动退出
    fmt.Println(v)
}

v, ok := <-ch // 已关闭：v 是零值，ok 是 false
fmt.Println("接收已关闭:", v, ok) // 0 false
```

预期输出：

```txt
1
2
接收已关闭: 0 false
```

`ok == false` 是「channel 已关闭且缓冲已空」的信号，`range` 把它内建了。

关闭有两条硬规则，违反即 panic：

- **向已关闭的 channel 发送**：`panic: send on closed channel`。
- **关闭已关闭的 channel**：`panic: close of closed channel`。

这两条规则的推论是社区约定：**channel 由发送方关闭，且只关一次**。接收方绝不 close——接收方无法知道是否还有其他发送者。

## 6. goroutine 泄漏 {#goroutine-leak}

goroutine 没有显式停止 API。一个 goroutine 卡在永远无法就绪的发送或接收上，就会永久挂起，占着内存——这就是 goroutine 泄漏。两个典型形态：

```go
// 形态一：发送无人接收
ch := make(chan int)
go func() { ch <- 1 }() // 若后续没人接收，此 goroutine 永久阻塞

// 形态二：等待永不关闭的 channel
done := make(chan struct{})
go func() { <-done }() // 若 done 永远不会被 close，此 goroutine 永久阻塞
```

泄漏的失败信号：程序内存缓慢增长；用 pprof 查看 goroutine 数量持续上升（pprof 在进阶路径「性能剖析与优化」展开）。规避原则：

- 每个 goroutine 都要回答「它什么时候退出」。退出条件来自：channel 关闭、`select` 超时、`context.Context` 取消（下一批页面展开）。
- 形态一场景（发送方结束、接收方循环收）用「发送方 close + 接收方 range」，关闭即退出信号。

一个版本相关的补充：Go 1.22 之前，`for range` 的循环变量每轮复用同一个变量，goroutine 闭包里捕获循环变量会拿到「最后一轮的值」，经典解法是把变量作为参数传入。**Go 1.22 起每个迭代的循环变量是新建的，本页第 3 节的 `go check(url, results)` 已经不需要这个参数传值技巧**；维护旧代码（Go 1.21 及更早）时，见到「goroutine 输出全是最后一个元素」记得套用这个解法。

## 读完本页后

你掌握了 Go 并发的第一套工具：goroutine + channel + select。下一步是共享变量场景——互斥锁、读写锁、`sync.Map` 与竞态检测（规划中）；当前可先用[官方 Tour 的 Concurrency 一节](https://go.dev/tour/concurrency/1)巩固本页概念。
