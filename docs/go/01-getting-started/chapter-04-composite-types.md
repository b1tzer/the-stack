---
type: tutorial
level: basic
---

# 复合类型：数组、slice、map 与 struct

读完这一页，你能用数组、slice、map 和 struct 组织数据，并完成一个词频统计程序；同时你知道了 slice 共享底层数组和 nil map 不可写这两个新手高频坑的现象与规避方式。前置知识：读完[语法骨架](./chapter-03-language-basics.md)，会用 `for`、`if` 和 `fmt.Printf`。

## 1. 数组：定长且是值

数组长度固定，长度是类型的一部分：

```go
var a [3]int            // 零值 [0 0 0]
b := [3]int{1, 2, 3}    // 字面量
c := [...]int{1, 2, 3}  // 用 ... 让编译器数长度
```

数组是**值**：赋值和传参会整体拷贝。

```go
d := b
d[0] = 9
fmt.Println(b) // [1 2 3]，不受影响
fmt.Println(d) // [9 2 3]
```

这个行为与 C（数组退化为指针）完全不同。也正因为拷贝，实际代码里数组用得少，[切片](#2-切片-slice)才是主角。

## 2. 切片 slice：动态长度

切片是对底层数组的「视图」，声明时不给长度：

```go
s := []int{1, 2, 3}
fmt.Println(len(s)) // 3，元素个数
fmt.Println(cap(s)) // 3，底层数组容量
```

用 `make` 创建指定长度与容量的切片：

```go
s := make([]int, 3, 5) // 长度 3、容量 5，元素为零值
```

`append` 追加元素。容量不够时自动分配新的底层数组并把元素拷过去，这一步叫扩容：

```go
s := []int{1, 2}
s = append(s, 3, 4)
fmt.Println(s) // [1 2 3 4]
```

注意 `append` 的返回值必须接住（通常写 `s = append(s, ...)`）：它可能返回一个新的底层数组。

切片操作 `s[lo:hi]` 截取 `lo` 到 `hi-1` 的元素，**与 `s` 共享底层数组**：

```go
s := []int{1, 2, 3}
t := s[:2]  // t 是 [1 2]
t[0] = 9    // 底层数组被改
fmt.Println(s) // [9 2 3]
```

这是 Go 新手最高频的坑之一：两个切片共享底层数组，改一个另一个跟着变。完整机制（扩容、拷贝时机）在核心路径的「slice 与 map 的底层行为」页展开，本页只需记住：**通过切片操作得到的切片共享数据，改动会互相可见；要独立副本时用 `copy` 新建切片。**

一个与 map 相反的行为：nil 切片可以 `append`、可以求长度：

```go
var s []int      // nil，len(s) == 0
s = append(s, 1) // 合法，正常工作
```

## 3. map：键值对

map 用 `map[键类型]值类型` 声明：

```go
m := map[string]int{"a": 1, "b": 2}
m2 := make(map[string]int)
m2["c"] = 3
```

读取不存在的键**不报错**，返回该值类型的零值：

```go
v := m["missing"]
fmt.Println(v) // 0
```

零值有时确实是有效值（比如计数本来就该是 0），所以 Go 提供「comma ok」惯用法区分「不存在」与「值为零」：

```go
v, ok := m["missing"]
if !ok {
    fmt.Println("键不存在")
}
```

`delete(m, "a")` 删除键。

**nil map 不能写入**，这是与 nil slice 的关键差异：

```go
var m map[string]int // 声明但未初始化，是 nil
m["a"] = 1           // panic: assignment to entry in nil map
```

失败信号是运行时 `panic`，程序直接崩溃并打印堆栈。规避方式：声明后 `make`，或用字面量初始化。只读操作（取零值、求长度）对 nil map 安全。

## 4. struct：字段集合

`type` 定义新类型，struct 聚合字段：

```go
type Point struct {
    X int
    Y int
}

p := Point{1, 2}        // 按顺序
q := Point{X: 10, Y: 20} // 按字段名，顺序无关
p.X = 5                  // 点号访问
```

字段名首字母大写表示「导出」——其他包可以访问；小写表示包内私有。这个规则来自 Go 的命名约定，核心路径的「方法、接口与类型系统」页展开。

## 5. for range 遍历

`for range` 遍历切片与 map：

```go
for i, v := range []int{1, 2, 3} {
    fmt.Println(i, v) // 索引与值
}

for _, v := range []int{1, 2, 3} {
    fmt.Println(v) // 只要值
}

for i := range []int{1, 2, 3} {
    fmt.Println(i) // 只要索引
}
```

两个注意点：

- **map 的遍历顺序是不保证的**，每次运行都可能不同。需要有序输出时先收集键、排序、再按序取。
- 从 Go 1.22 起，每次迭代的循环变量是新建的，闭包捕获循环变量不会再踩到经典陷阱。如果你在维护旧代码库（Go 1.21 及更早），这个坑仍然存在，核心路径会详述。

## 6. 组装：词频统计

用本页类型写一个统计句子词频的程序。`main.go` 内容：

```go
package main

import (
    "fmt"
    "strings"
)

func main() {
    text := "the quick brown fox jumps over the lazy dog the fox"

    counts := make(map[string]int)
    for _, word := range strings.Fields(text) {
        counts[word]++
    }

    for word, count := range counts {
        fmt.Printf("%-8s %d\n", word, count)
    }
}
```

`strings.Fields` 按空白把句子切成单词切片；`counts[word]++` 对不存在的键也安全——读取零值再加一写回。运行 `go run .`，输出：

```txt
fox      2
the      3
quick    1
brown    1
jumps    1
over     1
lazy     1
dog      1
```

你机器上的行顺序大概率不同，这正是第 5 节说的 map 遍历无序。第 8 行用 `%-8s` 左对齐占 8 个字符宽，让数字对齐。

## 读完本页后

你已经会用 Go 的四种复合类型，并且知道 slice 共享底层数组、nil map 不可写这两个坑。下一步读[函数与错误处理](./chapter-05-functions-errors.md)，学习 Go 最核心的约定：函数如何声明，错误如何返回和检查。
