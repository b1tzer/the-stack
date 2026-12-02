---
type: explanation
level: intermediate
---

# slice 与 map 的底层行为

读完这一页，你理解了 slice 的三字段结构与共享底层数组的三种后果、append 扩容的大致规律，以及 map 的三个行为边界：nil map 不可写、遍历无序、并发写直接崩溃。这些是 Go 社区最高频的踩坑点。前置知识：读完入门路径的[复合类型](../01-getting-started/chapter-04-composite-types.md)，会使用 slice 与 map 的基本操作。

本页现象均在 Go 1.27.4 上实测；涉及实现细节处会标注版本差异。

## 1. slice 是三个字段的视图

切片不是一个「动态数组对象」，而是一个三字段结构体：

```text
type slice struct {
    ptr *element // 指向底层数组的元素
    len int      // 长度：可访问的元素个数
    cap int      // 容量：底层数组从 ptr 到末尾的元素个数
}
```

同一块底层数组可以对应多个 slice 头，每个头有不同的 `len` 和 `cap`。这是所有切片行为的总根源。三个字段的当前值可以用 `len()`、`cap()` 和切片操作观察：

```go
a := []int{1, 2, 3, 4}
b := a[1:3] // ptr 指向 a 的第 2 个元素
fmt.Println(b, len(b), cap(b)) // [2 3] 2 3
```

`b` 与 `a` 共享同一底层数组，`cap(b)` 是 3：从 `b` 起点到数组末尾还有 3 个元素。

## 2. append 与扩容

`append` 在容量够时直接写入底层数组；不够时分配**新的底层数组**，把旧元素拷过去再追加，并返回指向新数组的 slice。

扩容的具体幅度是实现细节，随版本变化。在 Go 1.27.4 上实测：

```go
s := []int{}
for i := 0; i < 20; i++ {
    s = append(s, i)
    fmt.Printf("len=%2d cap=%2d\n", len(s), cap(s))
}
```

```txt
len= 1 cap= 4
len= 2 cap= 4
len= 3 cap= 4
len= 4 cap= 4
len= 5 cap= 8
len= 6 cap= 8
len= 7 cap= 8
len= 8 cap= 8
len= 9 cap=16
...
```

容量大致按 2 倍增长（大容量时的增长系数更小，Go 1.18 起约 1.25 倍）。**结论不是「记住倍数」，而是两条使用规则**：

1. `append` 的返回值必须接住，因为扩容可能返回新数组的视图。
2. 不要把容量当作可依赖的语义。需要精确控制时用 `make([]T, len, cap)` 显式指定，`cap` 给足预期数量可以避免中途扩容拷贝。

## 3. 共享底层数组的三种后果

**后果一：切片操作产生的视图互相可见**。入门路径已演示：

```go
a := []int{1, 2, 3, 4}
b := a[:2]  // b 是 a 的视图
b[0] = 9
fmt.Println(a) // [9 2 3 4]
```

**后果二：append 到容量未满的视图会覆盖「别人的」元素**。这是最隐蔽的坑：

```go
a := []int{1, 2, 3, 4}
b := a[:2]        // len=2，cap=4，容量未满
b = append(b, 9)  // 容量够，直接写入底层数组第 3 位
fmt.Println(a)    // [1 2 9 4]——a 的第三个元素被改了
fmt.Println(b)    // [1 2 9]
```

`b` 扩容前容量是 4，`append` 没有分配新数组，9 写进了 `a` 的第三个位置。**只要两个 slice 共享底层数组，且视图的 `cap` 未耗尽，`append` 就会原地改写对方的数据。**

**后果三：大数组的小切片让整个数组无法回收**。垃圾回收按底层数组整体回收：

```go
big := make([]byte, 1<<30) // 1 GiB
small := big[:8]           // 只用前 8 字节
// 只要 small 存活，整个 1 GiB 数组都无法被回收
```

需要长期持有小片段时，用 `copy` 复制到独立数组：

```go
keep := make([]byte, 8)
copy(keep, big[:8]) // 之后 big 可以被回收
```

`copy` 是唯一保证「两 slice 从此独立」的方式。字符串的切片操作同样不复制数据（`s[0:5]` 仍引用原字符串的内存），原理相同。

## 4. map 的三个行为边界

**nil map 不能写**：

```go
var m map[string]int // nil
m["a"] = 1           // panic: assignment to entry in nil map
```

声明后必须 `make` 或字面量初始化。读操作对 nil map 安全（返回零值）。

**map 遍历无序，且每次运行顺序都可能不同**。这是刻意的：运行时给每次迭代一个随机起点，防止程序依赖插入顺序。需要有序时先收集键、排序、再按序取。

**并发读写直接崩溃**。两个 goroutine 同时写同一个 map：

```go
m := map[string]int{}
go func() { for { m["a"] = 1 } }()
go func() { for { m["b"] = 2 } }()
time.Sleep(500 * time.Millisecond)
```

运行结果是进程级崩溃，不是错误返回值：

```txt
fatal error: concurrent map writes
```

这是 Go 里少有的「不可恢复」运行时错误之一：map 检测到并发写时直接终止程序，因为此时 map 内部结构可能已经损坏。**两个失败信号值得记住**：

- 普通运行：`fatal error: concurrent map writes`，程序退出。
- 用 `-race` 运行：竞态检测器会在更早的时机报 `WARNING: DATA RACE`，并指出两个冲突的写位置。排查并发问题先用 `go run -race`。

并发场景下保护 map 的手段——互斥锁、读写锁、`sync.Map`、或改用 channel——在并发系列后续页（共享变量与 sync 包，规划中）展开。

## 5. 心智模型回顾

| 对象 | 本质 | 最大坑 |
| :-- | :-- | :-- |
| slice | 三字段视图（ptr/len/cap），多个头可共享一个数组 | `append` 原地覆盖共享数组；大数组被小视图拖住 |
| map | 运行时管理的哈希表，零值 nil | nil 不能写；并发写 fatal |

处理共享数据的判断顺序：先问「这个 slice 会和别人共享底层数组吗」。来源是切片操作、`append` 返回值，还是 `make` 新建，决定了要不要 `copy` 隔离。

## 读完本页后

你理解了 slice 与 map 的行为机制和失败信号。下一步读[错误处理惯用法](./chapter-03-error-handling.md)，掌握 `errors.Is`、`errors.As` 与 panic 的正确边界。
