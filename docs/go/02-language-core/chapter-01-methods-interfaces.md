---
type: tutorial
level: intermediate
---

# 方法、接口与类型系统

读完这一页，你能为类型定义方法、用接口做抽象并正确选择值接收者与指针接收者；你还会知道 Go 接口两个最著名的坑——typed nil 与「返回接口」——的现象和规避方式。前置知识：完成[入门路径](../01-getting-started/chapter-06-first-cli.md)，会写 struct、函数和错误处理。

## 1. 方法与接收者

方法是把函数绑定到类型上：在 `func` 和函数名之间加一个接收者参数。

```go
type Circle struct{ Radius float64 }

func (c Circle) Area() float64 {
    return 3.14159 * c.Radius * c.Radius
}
```

`(c Circle)` 是接收者。调用方式：

```go
c := Circle{Radius: 2}
fmt.Println(c.Area()) // 12.56636
```

接收者有两种：值接收者 `(c Circle)` 和指针接收者 `(c *Circle)`。区别只有一点：**值接收者拿到的是副本，指针接收者拿到的是原值本身。**

```go
func (c Circle) ScaleValue(f float64) { c.Radius *= f }  // 改副本，无效
func (c *Circle) ScalePtr(f float64)  { c.Radius *= f }  // 改原值

c := Circle{Radius: 2}
c.ScaleValue(3)
fmt.Println(c.Radius) // 2，没变
c.ScalePtr(3)
fmt.Println(c.Radius) // 6，变了
```

选择标准按顺序判断：

1. 方法要**修改接收者状态**，用指针接收者。
2. 类型很大（比如含大数组的 struct），指针接收者避免每次调用整体拷贝。
3. 其余情况用值接收者。特别提醒：**同一个类型的方法不要混用两种接收者**——Go 社区普遍建议一个类型要么全部值接收、要么全部指针接收，混用会让「值能不能满足接口」变得难以判断。

## 2. 接口：隐式实现

接口声明一组方法，任何类型只要实现了这些方法，就自动实现该接口——不需要 `implements` 关键字：

```go
type Shape interface {
    Area() float64
}
```

`Circle` 和 `Square` 都实现了 `Area`，因此都可以赋给 `Shape`：

```go
type Square struct{ Side float64 }

func (s *Square) Area() float64 {
    return s.Side * s.Side
}

func printArea(s Shape) {
    fmt.Printf("面积：%.2f\n", s.Area())
}

printArea(Circle{Radius: 2})  // 12.57
printArea(&Square{Side: 3})   // 9.00
```

注意第二行传的是 `&Square`。因为 `Square` 的 `Area` 是**指针接收者**方法，只有 `*Square` 实现了 `Shape`，`Square` 本身没有。而 `Circle` 是值接收者，`Circle` 和 `*Circle` 都实现了 `Shape`。

**方法集规则**：

- 类型 `T` 的方法集 = 所有值接收者方法。
- 类型 `*T` 的方法集 = 值接收者方法 + 指针接收者方法。

所以「指针接收者方法定义在 `T` 上，`T` 不满足接口」是常见编译错误信号：把 `printArea(square)` 改成传 `&square` 即可。编译错误会明确指出，例如 `Square does not implement Shape (Area method has pointer receiver)`。

## 3. 接口值的结构：typed nil 陷阱

接口值内部是两个成分：**动态类型**和**动态值**。`var s Shape` 声明时两者都为空，`s == nil` 为真。把**类型明确的 nil 指针**赋给接口后，动态类型非空：

```go
var p *Square          // nil 指针
var shape Shape = p    // 动态类型 *Square，动态值 nil
fmt.Println(shape == nil) // false！
```

输出 `false`，这是 Go 接口最著名的坑：**typed nil——接口里有类型、没有值，与 nil 比较不相等**。后果很实际：一个函数把 nil 指针当作错误返回时，调用方的 `err != nil` 判断会误判。

```go
func getLogger() Logger {
    var p *FileLogger // 忘记初始化
    return p          // 返回 typed nil
}

logger := getLogger()
if logger != nil {    // 误判：进入分支
    logger.Log("...") // 调用 nil 指针方法，panic
}
```

规避方式：**返回错误时永远返回裸 `nil`，不要返回「类型化的 nil」**。实现函数时，如果结果变量是接口类型，直接用 `return nil`；如果结果是具体类型，先判空再决定返回什么。这个坑的完整机制（接口值的内存布局）在进阶路径「接口与反射的底层实现」展开。

## 4. 类型断言与 type switch

接口值可以安全地还原成具体类型，用「comma ok」断言：

```go
var any Shape = Circle{Radius: 5}
if c, ok := any.(Circle); ok {
    fmt.Println("圆半径", c.Radius) // 5
}
```

断言失败时 `ok` 为 `false`，不会 panic；不带 `ok` 的裸断言 `any.(Circle)` 失败会 panic。

多个类型分支用 type switch：

```go
switch v := any.(type) {
case Circle:
    fmt.Println("圆，半径", v.Radius)
case *Square:
    fmt.Println("正方形，边长", v.Side)
default:
    fmt.Println("未知形状")
}
```

## 5. 接口设计的三条惯例

**接口要小**。标准库最常用的 `io.Reader` 只有一个方法 `Read`。单方法接口容易实现、容易组合，接口越大越难复用。

**编译期断言实现关系**。想让「实现接口」这一契约在编译期强制检查，用空白标识符声明：

```go
var _ io.Writer = (*myWriter)(nil)
```

`*myWriter` 不实现 `io.Writer` 时这行编译失败。它出现在类型定义旁边，既当文档也当测试。

**函数返回具体类型，参数接收接口**。Reddit r/golang 总结的「interface 常见错误」第一条就是 returning interfaces：函数返回接口类型会把抽象强加给调用方，调用方反而无法复用具体类型的其他方法。正确姿势是**函数返回具体类型，函数参数接收接口**——由调用方决定要什么抽象。

## 6. 组装：可切换的日志器

把本页知识组装成一个可运行程序：`Logger` 接口有两种实现，程序运行中切换。完整代码：

```go
package main

import (
    "fmt"
    "os"
)

type Logger interface {
    Log(msg string) error
}

type StdoutLogger struct{}

func (l StdoutLogger) Log(msg string) error {
    _, err := fmt.Println(msg)
    return err
}

type FileLogger struct{ f *os.File }

func (l *FileLogger) Log(msg string) error {
    _, err := fmt.Fprintln(l.f, msg)
    return err
}

func main() {
    var logger Logger = StdoutLogger{}
    _ = logger.Log("第一条日志")

    f, err := os.Create("app.log")
    if err != nil {
        fmt.Println("创建日志文件失败:", err)
        return
    }
    defer f.Close()

    logger = &FileLogger{f: f}
    if err := logger.Log("第二条日志"); err != nil {
        fmt.Println("写日志失败:", err)
    }

    if fl, ok := logger.(*FileLogger); ok {
        fmt.Println("当前日志写入:", fl.f.Name())
    }
}
```

运行：

```txt
第一条日志

当前日志写入: app.log
```

`app.log` 内容为 `第二条日志`。注意三个细节：

- `StdoutLogger` 是值接收者（空 struct 不需要指针），`FileLogger` 是指针接收者（持有文件句柄），赋值给接口时分别写 `StdoutLogger{}` 和 `&FileLogger{f: f}`。
- 换 logger 只是换赋值，`logger.Log(...)` 的调用形式不变——这就是接口的价值：**行为可替换，调用方无感**。
- 最后的类型断言演示了「需要具体类型能力时」的还原方式。

## 读完本页后

你掌握了 Go 类型系统的抽象层。接口的底层结构（为什么 typed nil 存在）在进阶路径展开；下一步读[slice 与 map 的底层行为](./chapter-02-slice-map-internals.md)，弄清入门路径里埋下的「共享底层数组」机制。
