---
type: explanation
level: basic
---

# 泛型与 Trait

读完这一页，你能用泛型写对多种类型生效的代码，用 Trait 声明类型的行为约定，并给方法加约束。前置知识：读过[结构体、枚举与模式匹配](./chapter-04-struct-enum-match.md)。

## 1. 泛型：同一份逻辑，多种类型

泛型把「类型」变成参数。一个求列表最大值的函数，逻辑与元素类型无关，可以只写一遍：

```rust
fn largest<T: PartialOrd>(list: &[T]) -> &T {
    let mut largest = &list[0];
    for item in list {
        if item > largest {
            largest = item;
        }
    }
    largest
}

fn main() {
    let numbers = vec![34, 50, 25, 100, 65];
    println!("最大的是 {}", largest(&numbers));

    let chars = vec!['y', 'm', 'a', 'q'];
    println!("最大的是 {}", largest(&chars));
}
```

输出：

```txt
最大的是 100
最大的是 y
```

一个失败情况要留意：`list` 为空时 `&list[0]` 会 panic。示例只为演示泛型而省略了这层处理；生产代码可以先判断空列表，或改用 `iter().max()`——它对空迭代器返回 `None`，不会 panic。

`<T>` 声明类型参数，函数签名里的 `&[T]` 和 `&T` 用同一套类型。`T: PartialOrd` 是**约束**（bound），声明「`T` 必须支持 `>` 比较」——不是所有类型都能比较大小（比如 `String` 能，`HashMap` 和未实现 `PartialOrd` 的自定义类型不能），约束让编译器在调用处检查这一点。

泛型同样适用于结构体和枚举：

```rust
struct Point<T> {
    x: T,
    y: T,
}

fn main() {
    let integer = Point { x: 5, y: 10 };
    let float = Point { x: 1.0, y: 4.0 };
    println!("{} {}", integer.x, float.y);
}
```

输出：

```txt
5 4
```

标准库的集合类型几乎都是泛型的：`Vec<T>`、`Option<T>`、`Result<T, E>`。泛型是编译期展开的（单态化），每个用到的具体类型各生成一份代码，运行时不比手写慢——这是 Rust「零成本抽象」的一部分。

## 2. Trait：声明共同行为

Trait 声明一组方法签名，描述「类型能做什么」。前面例子里的约束 `T: PartialOrd`，意思是 `T` 实现了 `PartialOrd` 这个 Trait。

自定义一个 Trait：

```rust
trait Summary {
    fn summarize(&self) -> String;
}
```

给类型实现 Trait：

```rust
struct Article {
    title: String,
}

impl Summary for Article {
    fn summarize(&self) -> String {
        format!("《{}》", self.title)
    }
}

fn main() {
    let article = Article {
        title: String::from("Rust 所有权"),
    };
    println!("{}", article.summarize());
}
```

输出：

```txt
《Rust 所有权》
```

实现规则：`impl Trait名 for 类型名`。方法签名必须与 Trait 声明一致。一个类型可以实现任意多个 Trait，每个 Trait 各写一个 `impl` 块。

Trait 与很多语言里的「接口」类似，但有两个关键差异。第一，Trait 可以有**默认实现**——声明时写方法体，实现者不写就沿用默认：

```rust
trait Summary {
    fn summarize(&self) -> String {
        String::from("（摘要暂缺）")
    }
}

struct Photo;

impl Summary for Photo {} // 空的实现块，使用默认实现

fn main() {
    let photo = Photo;
    println!("{}", photo.summarize());
}
```

输出：

```txt
（摘要暂缺）
```

第二，Trait 可以在**不修改原类型**的情况下为它追加行为，但受孤儿规则约束：类型和 Trait 至少有一个定义在当前 crate 里。这条规则防止两个 crate 给同一个外部类型实现同一个 Trait 造成冲突，但它也是实际开发中的常见摩擦点——你想给标准库类型实现自己的 Trait 没问题，想给自己类型实现第三方 Trait 也没问题，但给第三方类型实现第三方 Trait 不行。绕过方式通常是用包装类型（newtype）。

## 3. 约束：规定函数能接受什么

函数参数写成 `impl Trait` 或 `<T: Trait>`，两种语法等价：

```rust
fn notify(item: &impl Summary) {
    println!("快讯：{}", item.summarize());
}
```

```rust
fn notify<T: Summary>(item: &T) {
    println!("快讯：{}", item.summarize());
}
```

多个约束用 `+` 连接，多个类型参数用 `<T: Trait1 + Trait2>` 或 `where` 子句。约束越少，函数适用面越广；约束越多，函数体内能用的能力越多。标准做法是：**只写函数体内真正用到的约束**。

调用带约束的函数时，编译器在调用点检查实参类型是否满足约束。这是 Rust 泛型与动态语言的差别：错误发生在编译期、在调用处，而不是运行时、在函数深处。

## 4. 派生：批量生成常见实现

很多 Trait 的实现是机械的，比如「两个值相等」「能打印」。用 `#[derive(...)]` 让编译器自动生成：

```rust
#[derive(Debug, Clone, PartialEq)]
struct Point {
    x: i32,
    y: i32,
}

fn main() {
    let p1 = Point { x: 1, y: 2 };
    let p2 = p1.clone();           // Clone：复制一份

    println!("{p1:?}");            // Debug：打印结构
    println!("相等？{}", p1 == p2); // PartialEq：比较相等
}
```

输出：

```txt
Point { x: 1, y: 2 }
相等？true
```

常用的可派生 Trait：`Debug`（调试打印，`{p:?}` 格式）、`Clone`（显式复制）、`PartialEq`（`==` 比较）、`Default`（默认值）。`derive` 是**过程宏**的一种用法，本阶段按「自动生成代码」理解即可，宏的机制在后续系列展开。

读完这一页，你有了抽象代码的手段：泛型去重、Trait 定约定、约束限范围。这些抽象作用于「单个值」；下一章[集合与切片](./chapter-06-collections.md)处理「一批值」——`Vec`、`String`、`HashMap` 以及贯穿它们的切片。
