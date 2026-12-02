---
type: tutorial
level: intermediate
---

# 共享变量与 sync 包

读完这一页，你能用互斥锁保护共享变量、用读写锁优化读多写少场景、用原子操作计数，并会用 `-race` 检测数据竞争。前置知识：读完[goroutine 与 channel](./chapter-04-goroutines-channels.md)，会用 goroutine 和 WaitGroup。

## 1. 数据竞争与 race detector

先看一个「看起来没问题」的程序：1000 个 goroutine 对同一个计数器加一。

```go
package main

import (
    "fmt"
    "sync"
)

func main() {
    counter := 0

    var wg sync.WaitGroup
    for i := 0; i < 1000; i++ {
        wg.Add(1)
        go func() {
            defer wg.Done()
            counter++
        }()
    }
    wg.Wait()
    fmt.Println("counter =", counter)
}
```

普通运行可能输出 `counter = 1000`——**跑出正确答案不代表程序正确**。用竞态检测器运行：

```bash
go run -race race.go
```

```txt
==================
WARNING: DATA RACE
Read at 0x00c000012158 by goroutine 10:
  main.main.func1()
      .../race.go:16
Previous write at 0x00c000012158 by goroutine 7:
  main.main.func1()
      .../race.go:16
==================
```

`counter++` 是「读—加—写」三步，两个 goroutine 交错执行时中间态互相覆盖，最终计数可能小于 1000。`-race` 在编译产物里插入检测代码，能报告冲突的具体代码行。**任何涉及并发的测试都应该跑一遍 `go run -race` 或 `go test -race`。**

## 2. sync.Mutex：互斥锁

用 `sync.Mutex` 保护共享状态。以「并发安全的计数器」为例：

```go
type SafeCounter struct {
    mu sync.Mutex
    m  map[string]int
}

func NewSafeCounter() *SafeCounter {
    return &SafeCounter{m: make(map[string]int)}
}

func (c *SafeCounter) Inc(key string) {
    c.mu.Lock()
    defer c.mu.Unlock()
    c.m[key]++
}

func (c *SafeCounter) Value(key string) int {
    c.mu.Lock()
    defer c.mu.Unlock()
    return c.m[key]
}
```

`Lock` 之后到 `Unlock` 之间的代码是临界区，同一时刻只有一个 goroutine 能执行。三条规则：

- **`defer c.mu.Unlock()` 是固定写法**：无论临界区怎么返回，锁都会释放。忘了 Unlock 的失败信号是程序永久卡死——其他 goroutine 在 `Lock()` 上永远阻塞。
- **锁保护的是数据不是函数**：`Value` 也要加锁，因为「读 map」与「写 map」并发也会触发 [slice 与 map 的底层行为](./chapter-02-slice-map-internals.md)里的 `concurrent map writes`。
- **锁不能拷贝**：`SafeCounter` 必须通过指针使用。值拷贝会把锁一起复制，两个 goroutine 各自锁各自的副本，等于没有锁。`go vet` 能查出「锁被拷贝后使用」的代码。

用上一页的并发模式验证：

```go
c := NewSafeCounter()

var wg sync.WaitGroup
keys := []string{"a", "b", "c"}
for _, k := range keys {
    for i := 0; i < 100; i++ {
        wg.Add(1)
        go func(k string) {
            defer wg.Done()
            c.Inc(k)
        }(k)
    }
}
wg.Wait()

for _, k := range keys {
    fmt.Println(k, c.Value(k))
}
```

预期输出 `a 100 / b 100 / c 100`（顺序固定，因为是主 goroutine 顺序打印）。用 `go run -race` 再跑一遍，无警告。

## 3. sync.RWMutex：读写锁

读多写少的场景，普通互斥锁让所有读者互相排队。`sync.RWMutex` 允许**多个读者并发、写者独占**：

```go
type Cache struct {
    mu sync.RWMutex
    m  map[string]string
}

func (c *Cache) Get(key string) string {
    c.mu.RLock()         // 读者锁，读者之间不互斥
    defer c.mu.RUnlock()
    return c.m[key]
}

func (c *Cache) Set(key, value string) {
    c.mu.Lock()          // 写者锁，独占
    defer c.mu.Unlock()
    c.m[key] = value
}
```

选择标准：**读操作明显多于写操作时才值得用 RWMutex**。写锁要等所有读锁释放，读写混合的高频场景里 RWMutex 的调度开销可能比 Mutex 更差——拿不准时先用 Mutex，用 benchmark 说话。

## 4. sync/atomic：原子操作

只有「读改写一个整数」这种单一操作时，原子操作比互斥锁更轻：

```go
var counter atomic.Int64

var wg sync.WaitGroup
for i := 0; i < 1000; i++ {
    wg.Add(1)
    go func() {
        defer wg.Done()
        counter.Add(1)
    }()
}
wg.Wait()
fmt.Println("counter =", counter.Load()) // 1000
```

`atomic.Int64` 是 Go 1.19 起的类型化原子类型，`Add`/`Load`/`Store` 一次完成。原子操作适用于计数器、标志位等单变量；多个变量组成的复合状态仍需要互斥锁——原子操作之间没有「整体性」。

## 5. sync.Once：只执行一次

惰性初始化只想执行一次，用 `sync.Once`：

```go
var (
    config *Config
    once   sync.Once
)

func loadConfig() *Config {
    once.Do(func() {
        fmt.Println("执行加载……")
        config = &Config{value: "loaded"}
    })
    return config
}
```

多个 goroutine 并发调用 `loadConfig`，`once.Do` 保证函数体只执行一次，其他调用者阻塞到初始化完成。`fmt.Println("执行加载……")` 只会出现一行。

`sync.Map` 是另一个并发容器，但它的适用面很窄：只在「键只增不改、或键的集合相对稳定」的特殊场景优于「Mutex + map」。官方文档明确说普通 map 加锁在大多数场景性能更好，不把它当默认选择。

## 6. 选择清单

| 场景 | 工具 |
| :-- | :-- |
| 任意共享状态的读改写 | `sync.Mutex` |
| 读多写少的共享状态 | `sync.RWMutex` |
| 单个整数计数器、标志位 | `sync/atomic` |
| 一次性惰性初始化 | `sync.Once` |
| 等待一组 goroutine 完成 | `sync.WaitGroup`（见[goroutine 与 channel](./chapter-04-goroutines-channels.md)） |
| goroutine 之间传递数据所有权 | channel，优先于共享变量 |

最后一条是 Go 的立场：**能用 channel 传递数据，就不共享变量**。共享变量方案是「数据被多个 goroutine 同时需要」时的退路，本页的锁是让这条退路安全的工具。

## 读完本页后

你已经掌握 Go 共享变量的安全写法与 `-race` 检测。下一步读[Context](./chapter-06-context.md)，学习请求范围的取消、超时与传值。
