---
type: explanation
level: advanced
---

# 接口与反射的底层实现

读完这一页，你理解了接口值的两个 word 结构、typed nil 的内存机制、反射三定律与 struct tag 的读取原理，以及 unsafe.Pointer 与 uintptr 的区别。前置知识：读完[方法、接口与类型系统](../02-language-core/chapter-01-methods-interfaces.md)，会写接口和类型断言。

本页结构依据 Go 1.27.4 的 `src/runtime/runtime2.go` 与 `src/internal/abi/iface.go`。

## 1. 接口值的两个 word

接口值在内存中是固定两个 word（每个 word 一个指针大小）：

```go
// runtime/runtime2.go
type iface struct {          // 带方法的接口
    tab  *itab               // word 1：类型信息 + 方法表
    data unsafe.Pointer      // word 2：实际数据
}

type eface struct {          // 空接口 interface{} / any
    _type *_type             // word 1：类型信息
    data  unsafe.Pointer     // word 2：实际数据
}
```

`itab` 的组成（`internal/abi/iface.go`）：

```go
type ITab struct {
    Inter *InterfaceType     // 接口类型
    Type  *Type              // 具体类型
    Hash  uint32             // 类型哈希，type switch 用
    Fun   [1]uintptr         // 变长方法表，fun[0]==0 表示未实现
}
```

赋值 `var s Shape = Circle{...}` 做两件事：把 `Circle` 的 itab 地址写进 word 1，把数据的指针写进 word 2。调用 `s.Area()` 是「从 word 1 的方法表取函数地址，把 word 2 作为接收者传入」。

**typed nil 的机制**（承接核心路径的现象）：`var p *Square; var s Shape = p` 时，word 1 填了 `*Square` 的 itab，word 2 填了 nil。`s == nil` 比较的是**两个 word 是否都为空**——word 1 非空，所以不相等。调用方法时方法表照常取到函数，接收者传 nil，函数体里解引用就 panic。

**类型断言的成本**：`s.(Circle)` 查 word 1 的 itab 哈希与 `Circle` 是否匹配，是哈希查找不是字符串比较。频繁的断言循环可以用 type switch 的局部变量或直接持有具体类型来避免重复查询。

## 2. 反射：运行时的类型世界

反射（`reflect` 包）把编译期的类型系统暴露到运行期。官方文档「反射三定律」（go.dev/blog/laws-of-reflection）：

**定律一：反射可以从接口值得到反射对象。** `reflect.TypeOf(x)` 返回类型描述，`reflect.ValueOf(x)` 返回值的描述。`x` 是具体类型时，编译器先把它包成接口——反射的世界里一切以接口值开始，这与第 1 节的两 word 结构同源。

**定律二：反射可以从反射对象得到接口值。** `v.Interface()` 把 `reflect.Value` 还原成接口值。

**定律三：要修改反射对象，它必须可设置。** `reflect.ValueOf(u)` 拿到的是副本，`CanSet()` 为 false；`reflect.ValueOf(&u).Elem()` 拿到指向原值的视图，`CanSet()` 为 true。

实验验证：

```go
u := User{Name: "小明", Age: 30}

t := reflect.TypeOf(u)
v := reflect.ValueOf(u)
fmt.Println("类型:", t.Name(), "种类:", v.Kind()) // struct

pv := reflect.ValueOf(&u).Elem()
fmt.Println("ValueOf(u).CanSet =", v.CanSet())  // false
fmt.Println("Elem 后 CanSet =", pv.CanSet())    // true
pv.FieldByName("Age").SetInt(31)
fmt.Println("修改后:", u)                        // {小明 31}
```

## 3. struct tag 的读取原理

入门路径用过的 `json:"name"` 就是反射的应用：tag 是字段的字符串元数据，`encoding/json` 运行时通过反射读它：

```go
type User struct {
    Name string `json:"name"`
}

field, _ := reflect.TypeOf(User{}).FieldByName("Name")
fmt.Println(field.Tag.Get("json")) // name
```

`Tag.Get` 解析 `key:"value"` 空格分隔的格式，返回指定键的值。tag 只是文本——**约定由库定义**，`json` 键对 `json` 库有意义，对其他库只是普通字符串。自定义 tag 就是自定义一套键名约定。

tag 只能附在导出的结构体字段上，且 `reflect` 访问私有字段会受限——这是 Go 类型系统在反射世界里的边界：反射不是「绕过封装」的万能钥匙。

## 4. unsafe.Pointer 与 uintptr

进阶面试常问的一对概念，区别一句话：**`unsafe.Pointer` 是指针，GC 会追踪它；`uintptr` 是整数，GC 不管它。**

| | unsafe.Pointer | uintptr |
| :-- | :-- | :-- |
| 本质 | 指针 | 无符号整数 |
| GC 是否追踪引用 | 是 | 否 |
| 能做算术 | 否（Go 1.17 前可以，现已受限） | 是 |
| 转换 | `T*` ↔ Pointer 任意互转 | Pointer → uintptr → Pointer 需谨慎 |

`uintptr` 悬垂的机制：`p := unsafe.Pointer(&x)` 转成 `uintptr(addr)` 之后，如果 `x` 不再被任何指针引用，GC 可以回收它，`addr` 就指向已释放内存。规范要求「Pointer → uintptr → Pointer」的往返在**单表达式内**完成（如 `reflect` 内部的做法），中间存进变量就有悬垂风险。

`unsafe` 的适用场景很窄：与 cgo 互操作、把外部内存块转成 Go 结构体、实现 `reflect` 这类底层库。业务代码里出现 `unsafe` 通常意味着设计走了捷径。

## 5. 心智模型串联

```text
接口值 = 类型 word + 数据 word
   ├─ 空接口 eface：_type + data
   └─ 带方法接口 iface：itab + data
         └─ itab = 接口类型 + 具体类型 + 哈希 + 方法表

反射 = 运行期操作上述结构
struct tag = 存在类型元数据里的字符串，库约定其含义
unsafe = 绕过类型系统直接操作内存，最后一层逃生门
```

类型断言、反射、tag、unsafe 是同一套内存结构在不同层次的投影：类型断言在语言层用 itab，反射在标准库层读 `_type` 树，unsafe 直接动指针。理解了结构，四者的行为边界就都有了解释。

## 读完本页后

你已经理解 Go 类型系统的运行时层。下一步读[性能剖析与优化](./chapter-05-profiling.md)，把这些结构知识用在定位性能问题上。
