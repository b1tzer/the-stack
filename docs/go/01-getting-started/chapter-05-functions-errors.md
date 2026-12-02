---
type: tutorial
level: basic
---

# 函数与错误处理

读完这一页，你掌握了 Go 的函数声明与错误处理约定——错误作为返回值显式传递、调用方逐个检查，并完成了一个读取数字文件求和的程序。前置知识：读完[复合类型](./chapter-04-composite-types.md)，会写 slice 与 `for range`。

## 1. 函数声明

函数用 `func` 声明，参数类型写在名字后，返回类型写在参数列表后：

```go
func add(a int, b int) int {
    return a + b
}
```

同类型参数可以合并写：

```go
func add(a, b int) int {
    return a + b
}
```

无返回值时省略返回类型：

```go
func sayHello(name string) {
    fmt.Println("Hello,", name)
}
```

## 2. 多返回值

Go 的函数可以返回多个值，这是错误处理约定的基础：

```go
func divide(a, b float64) (float64, error) {
    if b == 0 {
        return 0, errors.New("除数为零")
    }
    return a / b, nil
}
```

`error` 是 Go 内置接口类型，表示「操作失败」。**约定：可能失败的函数，把 `error` 作为最后一个返回值**。成功时返回 `nil`，失败时返回非 `nil` 的错误。

创建错误的两个常用函数：

- `errors.New("描述")`：创建不带上下文的错误。
- `fmt.Errorf("模板 %v", 值)`：带格式的错误信息。

调用方必须检查错误：

```go
result, err := divide(10, 3)
if err != nil {
    fmt.Println("失败：", err)
    return
}
fmt.Println(result)
```

`if err != nil` 检查是 Go 代码里出现频率最高的语句。**不检查不会产生编译警告**——`err` 只是普通变量，忽略它是合法的。程序会带着错误继续跑，直到在更远处以更难排查的方式失败。看到返回 `error` 的函数，第一反应就是写检查。

## 3. 从标准库看约定

标准库严格遵循这套约定。`strconv.Atoi` 把字符串转成整数：

```go
n, err := strconv.Atoi("42")
if err != nil {
    fmt.Println("转换失败：", err)
    return
}
fmt.Println(n) // 42
```

传入非法输入时 `Atoi` 返回错误：

```go
n, err := strconv.Atoi("4a2")
if err != nil {
    fmt.Println("转换失败：", err) // strconv.Atoi: parsing "4a2": invalid syntax
}
```

错误信息里带着具体原因，这是 Go 社区约定：**错误信息要说明什么错了，而不是空泛的「failed」**。不要忽略 `err` 变量——需要用空白标识符跳过时必须是有意为之，例如只要成功标志：

```go
_, err = strconv.Atoi("42") // 只要 err，不要转换结果
```

## 4. 错误向上传递

处理不了的错误原样返回，由更上层决定怎么办。读文件的 `os.ReadFile` 演示完整链路：

```go
data, err := os.ReadFile("numbers.txt")
if err != nil {
    fmt.Println("读取失败：", err)
    return
}
fmt.Println(len(data), "字节")
```

如果文件不存在，输出：

```txt
读取失败：open numbers.txt: no such file or directory
```

错误信息里包含操作（`open`）、文件名和系统原因。当你的函数自己也返回错误时，用 `fmt.Errorf` 的 `%w` 动词把原始错误包进去，保留因果链：

```go
return 0, fmt.Errorf("读取配置文件失败: %w", err)
```

`%w` 会保留原始错误供上层用 `errors.Is`、`errors.As` 判断，这两个函数在核心路径的「错误处理惯用法」页展开。本页先用 `%w` 包裹、用 `%v` 打印。

## 5. defer：延迟执行

`defer` 让函数在**返回前**执行指定调用，常用来成对管理资源。例如打开文件后写：

```go
f, err := os.Open("numbers.txt")
if err != nil {
    return
}
defer f.Close() // 无论函数怎么返回，都会关闭文件
```

多个 `defer` 按后进先出的顺序执行。`defer` 与错误处理的组合是 Go 惯用写法，核心路径展开，本页知道它用于「记得善后」即可。

## 6. 组装：读取数字文件求和

把本页内容组装成完整程序：读取每行一个数字的文件，求和，处理全部两类错误。`main.go` 内容：

```go
package main

import (
    "fmt"
    "os"
    "strconv"
    "strings"
)

func readNumbers(path string) ([]int, error) {
    data, err := os.ReadFile(path)
    if err != nil {
        return nil, fmt.Errorf("读取 %s 失败: %w", path, err)
    }

    var nums []int
    for _, field := range strings.Fields(string(data)) {
        n, err := strconv.Atoi(field)
        if err != nil {
            return nil, fmt.Errorf("解析 %q 失败: %w", field, err)
        }
        nums = append(nums, n)
    }
    return nums, nil
}

func main() {
    nums, err := readNumbers("numbers.txt")
    if err != nil {
        fmt.Println(err)
        return
    }

    sum := 0
    for _, n := range nums {
        sum += n
    }
    fmt.Println("总和：", sum)
}
```

在同目录新建 `numbers.txt`：

```txt
12
34
56
```

运行 `go run .`，预期输出：

```txt
总和： 102
```

把 `numbers.txt` 删掉再运行，预期输出：

```txt
读取 numbers.txt 失败: open numbers.txt: no such file or directory
```

把文件里某一行改成 `abc` 再运行，预期输出：

```txt
解析 "abc" 失败: strconv.Atoi: parsing "abc": invalid syntax
```

三种输出对应三层错误链路：读文件失败、解析失败（带出错内容）、成功。注意 `readNumbers` 里的 `if err != nil` 检查缺一个，出错信息就会变成「总和：0」这类难以排查的静默失败。

## 读完本页后

你掌握了 Go 错误处理的骨架：错误作为返回值传递、调用方检查、`%w` 保留因果链、`defer` 善后。下一步读[入门收尾项目](./chapter-06-first-cli.md)，把前四页的知识组装成一个完整的命令行工具。
