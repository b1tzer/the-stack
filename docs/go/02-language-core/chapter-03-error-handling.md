---
type: howto
level: intermediate
---

# 错误处理惯用法

读完这一页，你能用 `fmt.Errorf` 的 `%w` 建立错误因果链，用 `errors.Is` 和 `errors.As` 按身份而不是按文本判断错误，并分清 error 与 panic 的适用边界。前置知识：完成入门路径的[函数与错误处理](../01-getting-started/chapter-05-functions-errors.md)，会写返回 error 的函数。

## 任务一：判断「是不是某个错误」

直接比较错误文本是反模式：文本会随版本和语言变化，而且 `%v` 拼接会丢失错误身份。正确做法是在包裹时保留身份，在判断时用 `errors.Is`。

**步骤 1：定义哨兵错误。** 哨兵是包级导出的 `error` 变量，代表一类可识别的失败：

```go
var ErrNotFound = errors.New("未找到记录")
```

**步骤 2：包裹时用 `%w`。** `%w` 把原始错误存进新错误内部，形成因果链：

```go
func lookup(key string) error {
    return fmt.Errorf("查询 %s 失败: %w", key, ErrNotFound)
}
```

**步骤 3：判断时用 `errors.Is`。** 它会沿着因果链逐层查找：

```go
err := lookup("user-1")
if errors.Is(err, ErrNotFound) {
    fmt.Println("确实是未找到")
}
fmt.Println(err)
```

预期输出：

```txt
确实是未找到
查询 user-1 失败: 未找到记录
```

**验证点**：把 `%w` 改成 `%v` 再跑，`errors.Is` 返回 `false`——错误文本看着一样，身份丢了。这是「包装错误但判断失效」的典型原因。

## 任务二：从错误链中提取结构化信息

哨兵只回答「是不是」。需要「错误里带了什么字段」时，用自定义错误类型和 `errors.As`：

```go
type ValidationError struct {
    Field string
    Value string
}

func (e *ValidationError) Error() string {
    return fmt.Sprintf("字段 %s 的值 %q 不合法", e.Field, e.Value)
}
```

`errors.As` 沿链查找第一个匹配类型的错误，并把找到的值写入目标：

```go
var ve *ValidationError
if errors.As(err, &ve) {
    fmt.Println("不合法字段:", ve.Field)
}
```

两个使用细节：

- `errors.As` 的第二个参数是**指向错误类型指针的指针**（`*ValidationError` 的地址），不是 `ValidationError` 的地址。写错类型编译期就会报 `*ValidationError does not implement error`。
- `err` 为 `nil` 时 `errors.As` 返回 `false`，不会 panic——所以可以在同一个 `if` 里既判 nil 又提取，不用先写 `if err != nil`。

`errors.Is` 与 `errors.As` 的选择：判断「是不是某一类错误」用 `Is`（配合哨兵），需要「读取错误携带的数据」用 `As`（配合错误类型）。一个函数可以两者都用：先 `Is` 快速分流，再 `As` 取详情。

## 任务三：决定返回 error 还是 panic

边界原则：**error 用于可预期、调用方该处理的失败；panic 用于程序自身的 bug。**

| 场景 | 用 | 理由 |
| :-- | :-- | :-- |
| 文件不存在、网络超时、参数非法 | `error` | 正常业务失败，调用方知道怎么办 |
| 数组越界、nil 指针解引用 | panic | 程序 bug，继续跑没有意义 |
| 程序初始化失败（配置缺失、监听端口失败） | panic | 没有降级路径，退出并打印堆栈是正确行为 |
| 库函数遇到内部不一致 | panic | 库代码无法替调用方决定 |

两个实践约束：

- **库代码不要 panic，业务代码不要 recover 库的 panic**。`recover` 只能捕获同一个 goroutine 里被 defer 保护的 panic，它救不了其他 goroutine，也不该被用来「吞掉 bug」。`recover` 的合法场景有限（比如服务端框架保护单个请求不受手误 panic 影响），日常业务代码几乎不需要它。
- 不要写 `panic(err)` 把普通错误升级成崩溃。错误应该向上传递，由最外层决定是打印退出还是重试。

## 失败信号汇总

| 症状 | 原因 | 处理 |
| :-- | :-- | :-- |
| `errors.Is` 返回 false，但文本里有目标字样 | 包裹时用了 `%v` 而非 `%w` | 包裹处改 `%w` |
| 编译报 `*X does not implement error` | `errors.As` 目标类型传错 | 目标写 `var x *X; errors.As(err, &x)` |
| 错误被上层吞掉、程序带着坏状态继续跑 | 某层 `if err != nil` 缺失 | 静态检查；返回 error 的函数必须逐层检查 |
| 用户看到「internal error」却查不到原因 | 错误链在某个 `%w` 断掉 | 每层包裹都用 `%w`，最外层打印完整链 |

## 综合示例：完整的错误链

```go
package main

import (
    "errors"
    "fmt"
)

var ErrNotFound = errors.New("未找到记录")

type ValidationError struct {
    Field string
    Value string
}

func (e *ValidationError) Error() string {
    return fmt.Sprintf("字段 %s 的值 %q 不合法", e.Field, e.Value)
}

func lookup(key string) error {
    return fmt.Errorf("查询 %s 失败: %w", key, ErrNotFound)
}

func main() {
    err := lookup("user-1")
    if errors.Is(err, ErrNotFound) {
        fmt.Println("Is 命中：确实是未找到")
    }
    fmt.Println("打印错误链：", err)

    var ve *ValidationError
    fmt.Println("As 提取 ValidationError：", errors.As(err, &ve), ve)

    ve2 := &ValidationError{Field: "age", Value: "abc"}
    if errors.As(ve2, &ve) {
        fmt.Println("As 命中类型：", ve.Field, ve.Value)
    }
}
```

预期输出：

```txt
Is 命中：确实是未找到
打印错误链： 查询 user-1 失败: 未找到记录
As 提取 ValidationError： false <nil>
As 命中类型： age abc
```

第二组 `As` 输出 `false`：`lookup` 的错误链里只有 `ErrNotFound`，没有 `ValidationError`——这正是 `As` 沿链查找失败时的正常表现。

## 读完本页后

你已经掌握 Go 错误处理的完整惯用法：哨兵 + `%w` + `Is`/`As` + panic 边界。下一步读[goroutine 与 channel](./chapter-04-goroutines-channels.md)，进入 Go 的并发世界。
