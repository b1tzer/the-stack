---
type: tutorial
level: basic
---

# 语法骨架：包、变量、类型与控制流

读完这一页，你理解了 Go 程序的基本骨架——包、变量、常量、基本类型和三种控制流语句，并完成了一个可运行的 FizzBuzz 程序。前置知识：跑通了[安装与第一个程序](./chapter-02-installation.md)里的 Hello World，知道 `go run` 怎么用。

本页沿用 `hello` 目录，每一步改完 `main.go` 后都可以用 `go run .` 验证。

## 1. 包与 import

每个 `.go` 文件以 `package` 声明开头，它决定文件属于哪个包。`package main` 是特殊的：可执行程序的入口包必须叫 `main`，且其中必须有一个 `func main()`。

`import` 引入其他包。单个包写一行，多个包用括号块：

```go
package main

import (
    "fmt"
    "math"
)
```

`fmt` 提供格式化输入输出，`math` 提供数学函数，两者都是标准库。本页暂时只用 `fmt`，改回 `main.go` 为：

```go
package main

import "fmt"

func main() {
    fmt.Println("Hello, 世界")
}
```

## 2. 变量

Go 有两种声明方式。`var` 显式声明，类型写在名字后面：

```go
var greeting string = "你好"
var count int = 3
```

类型可以从初始值推断时，省略类型：

```go
var greeting = "你好"
```

`:=` 是短变量声明，声明并赋值一步完成，只能在函数内使用：

```go
count := 3
```

`:=` 与 `var` 的区别只有两点：`:=` 不能写在函数外（包级变量必须用 `var`），且 `:=` 要求左侧至少有一个新变量。日常代码里函数内短变量用 `:=`，函数外与需要显式类型的场合用 `var`。

同一类型的一批变量可以合并声明：

```go
var a, b, c = 1, 2, 3
```

Go 里声明了局部变量却不使用，是**编译错误**——程序直接编译失败，不像多数语言那样只给一个可以忽略的警告。用不上的变量删掉；如果只是不需要某个值（比如多返回值里只关心一个），用 `_`（下划线）接住它。

## 3. 基本类型与零值

常用基本类型：

| 类型 | 含义 |
| :-- | :-- |
| `bool` | 布尔值 `true` / `false` |
| `string` | 字符串，UTF-8 编码 |
| `int` | 有符号整数，64 位平台上 64 位 |
| `int8` `int16` `int32` `int64` | 指定宽度的有符号整数 |
| `uint` `uint8` 等 | 无符号整数 |
| `byte` | `uint8` 的别名，表示单个字节 |
| `rune` | `int32` 的别名，表示一个 Unicode 码点 |
| `float32` `float64` | 浮点数，日常用 `float64` |

Go 没有隐式默认值概念上的「未初始化」：**所有变量声明后都有零值**。

| 类型 | 零值 |
| :-- | :-- |
| 数值 | `0` |
| `bool` | `false` |
| `string` | `""`（空串，不是 nil） |
| 指针、切片、map、函数、接口、channel | `nil` |

表中的 `nil` 对应其他语言（如 Java、C#）的 `null`：都表示「没有值」。区别是 `nil` 只能用于这六种类型；数值和字符串的「无值」是 `0` 和 `""`，不是 `nil`。

零值机制让声明即可用，不需要像某些语言那样先判空再初始化。用 `fmt.Printf` 可以观察零值。`%v` 是万能格式符，任何类型都能打印：

```go
package main

import "fmt"

func main() {
    var i int
    var f float64
    var b bool
    var s string
    fmt.Printf("i=%v f=%v b=%v s=%q\n", i, f, b, s)
}
```

预期输出：

```txt
i=0 f=0 b=false s=""
```

`%q` 给字符串加引号，空串因此可见。

## 4. 常量

`const` 声明常量，声明时必须赋值，之后不可变：

```go
const pi = 3.14159
const (
    statusOK    = 200
    statusFound = 302
)
```

## 5. for：唯一的循环

Go 只有 `for` 一种循环，三种写法：

```go
// 形式一：三子句，最接近 C 系写法
for i := 1; i <= 5; i++ {
    fmt.Println(i)
}

// 形式二：只有条件，相当于 while
n := 1
for n < 5 {
    n++
    fmt.Println(n)
}

// 形式三：无限循环
for {
    break
}
```

`i++` 在 Go 里是语句不是表达式，所以不能写 `j = i++`。没有 `while`、没有 `do-while`，所有循环都是 `for`。遍历切片和 map 的 `for range` 形式在[复合类型](./chapter-04-composite-types.md)页展开。

## 6. if 与 switch

`if` 的条件不带括号，但花括号必须同行：

```go
score := 85
if score >= 60 {
    fmt.Println("及格")
} else {
    fmt.Println("不及格")
}
```

`if` 支持「简短语句」：在条件前加一条语句，其变量作用域只限 if-else 块：

```go
if score := 85; score >= 60 {
    fmt.Println(score, "及格")
}
```

`switch` 默认每个 case 自动 break，不需要写 `break`；多个值共用一个分支用逗号：

```go
switch day {
case 1:
    fmt.Println("周一")
case 6, 7:
    fmt.Println("周末")
default:
    fmt.Println("工作日")
}
```

无表达式的 `switch` 等价于一串 if-else，适合多条件判断。Go 刻意没有三元运算符 `?:`，官方 FAQ 的解释是它常被用来写出难以阅读的表达式，`if-else` 更清晰。

## 7. 显式类型转换

数值之间必须显式转换，Go 不会隐式转换：

```go
var f float64 = 3.14
i := int(f) // 3，向零截断，不是四舍五入
```

`float64` 与 `int` 混用时编译报错，这是 Go 强迫你正视类型边界的体现。两个常见的坑：

- `string(65)` 得到的是 `"A"`（把码点 65 转成字符），**不是** `"65"`。数字转字符串用 `strconv.Itoa(65)` 或 `fmt.Sprint(65)`。
- 大数截断要小心：`int(3.99)` 是 `3`；四舍五入用 `math.Round`。

## 8. 组装：FizzBuzz

把本页语法组装成完整程序。`main.go` 内容：

```go
package main

import "fmt"

func main() {
    const max = 30

    for i := 1; i <= max; i++ {
        switch {
        case i%15 == 0:
            fmt.Println("FizzBuzz")
        case i%3 == 0:
            fmt.Println("Fizz")
        case i%5 == 0:
            fmt.Println("Buzz")
        default:
            fmt.Println(i)
        }
    }
}
```

运行 `go run .`，输出从 1 到 FizzBuzz，前 15 行是：

```txt
1
2
Fizz
4
Buzz
Fizz
7
8
Fizz
Buzz
11
Fizz
13
14
FizzBuzz
```

注意两个细节：`switch` 后没有表达式，case 直接写条件；case 按书写顺序匹配，`i%15` 必须先于 `i%3`，否则 15 的倍数会被 `Fizz` 分支截走——顺序即优先级。

## 读完本页后

你掌握了 Go 的最小语法集：包、变量、类型、常量、`for`、`if`、`switch` 与显式转换。下一步读[复合类型](./chapter-04-composite-types.md)，学习用 slice、map、struct 组织数据。
