---
type: explanation
level: basic
---

# 结构体、枚举与模式匹配

读完这一页，你能用结构体组织相关数据、用枚举表达互斥的多种情况，并用 `match` 和 `if let` 安全地处理它们。前置知识：读过[所有权与移动语义](./chapter-02-ownership.md)和[引用与借用](./chapter-03-borrowing.md)。

## 1. 结构体：命名一组相关数据

结构体把若干命名字段打包成一个类型：

```rust
struct User {
    username: String,
    email: String,
    active: bool,
}

fn main() {
    let mut user = User {
        username: String::from("alice"),
        email: String::from("alice@example.com"),
        active: true,
    };

    user.active = false; // 要改字段，整个 user 必须声明为 mut

    println!("{} {} {}", user.username, user.email, user.active);
}
```

输出：

```txt
alice alice@example.com false
```

字段缩写：初始化时如果变量名与字段同名，可以省略冒号部分：

```rust
let username = String::from("alice");
let user = User {
    username,            // 等价于 username: username
    email: String::from("alice@example.com"),
    active: true,
};
```

结构体更新语法：基于已有实例建新实例，只覆盖个别字段。注意这会**移动**未覆盖字段的值——`user1` 之后不能再使用：

```rust
fn main() {
    let user1 = User {
        username: String::from("alice"),
        email: String::from("alice@example.com"),
        active: true,
    };
    let user2 = User {
        email: String::from("bob@example.com"),
        ..user1              // 其余字段从 user1 移动过来
    };
    println!("{}", user2.email);
}
```

输出：

```txt
bob@example.com
```

除命名结构体外，还有两种形态：元组结构体（只有类型名和顺序字段，用于给已有类型起有区分度的名字）和单元结构体（无字段，作为标记）。它们的使用频率远低于命名结构体，遇到时再查即可。

## 2. 方法：绑定在类型上的函数

`impl` 块为结构体定义方法。方法的第一个参数是 `self`，表示调用者本身：

```rust
struct Rectangle {
    width: u32,
    height: u32,
}

impl Rectangle {
    fn area(&self) -> u32 {
        self.width * self.height
    }

    fn can_hold(&self, other: &Rectangle) -> bool {
        self.width >= other.width && self.height >= other.height
    }
}

fn main() {
    let a = Rectangle { width: 30, height: 50 };
    let b = Rectangle { width: 10, height: 20 };

    println!("a 的面积是 {}", a.area());
    println!("a 能放下 b 吗？{}", a.can_hold(&b));
}
```

输出：

```txt
a 的面积是 1500
a 能放下 b 吗？true
```

`&self` 是 `self: &Self` 的缩写，表示**只读借用**调用者。方法参数列表的第一个位置也可以用 `&mut self`（可变借用）或 `self`（拿走所有权，调用后调用者失效）。选哪个取决于方法需不需要修改、需不需要接管数据——判断依据是上一章的借用规则。

不带 `self` 的函数叫**关联函数**，通过 `类型名::函数名` 调用。`String::new()` 就是 `String` 的关联函数。常见的 `new` 构造函数：

```rust
impl Rectangle {
    fn square(size: u32) -> Rectangle {
        Rectangle { width: size, height: size }
    }
}

fn main() {
    let s = Rectangle::square(10);
    println!("{}", s.area());
}
```

输出：

```txt
100
```

## 3. 枚举：互斥的情况集合

枚举列出一个值所有可能的形态。每个变体可以携带数据，类型和数量各不相同：

```rust
enum IpAddr {
    V4(u8, u8, u8, u8),
    V6(String),
}

fn print_ip(ip: IpAddr) {
    match ip {
        IpAddr::V4(a, b, c, d) => println!("{a}.{b}.{c}.{d}"),
        IpAddr::V6(addr) => println!("{addr}"),
    }
}

fn main() {
    print_ip(IpAddr::V4(127, 0, 0, 1));
    print_ip(IpAddr::V6(String::from("::1")));
}
```

输出：

```txt
127.0.0.1
::1
```

枚举适合表达「值是这几种情况之一」：错误类型（成功或失败，各带数据）、协议消息、状态机状态。这种能力在大多数语言里要靠类继承或多个可空字段模拟，Rust 把它做成了一等公民。

标准库里最常用的枚举是 `Option`，定义等价于：

```rust
enum Option<T> {
    None,
    Some(T),
}
```

它表达「可能有值，可能没有」：`Some(value)` 有值，`None` 没有。注意 `Option` 不能与值混用——`i32` 和 `Option<i32>` 是不同类型，试图直接相加是编译错误。这让「空值」不再是运行时才发现的意外：编译器逼你在所有可能为空的地方显式处理两种分支。`Option` 的完整处理方式在[错误处理](./chapter-07-error-handling.md)一章展开。

## 4. match：按形态分支

`match` 把值与若干模式逐一匹配，执行第一个命中的分支。分支必须**穷尽**所有可能，且每个分支都能绑定数据：

```rust
fn main() {
    let config_max = Some(3u8);

    match config_max {
        Some(max) => println!("最大值配置为 {max}"),
        None => println!("没有配置最大值"),
    }
}
```

输出：

```txt
最大值配置为 3
```

`match` 是表达式，分支返回的值可以被绑定：

```rust
fn value_in_cents(coin: &str) -> u32 {
    match coin {
        "penny" => 1,
        "nickel" => 5,
        "dime" => 10,
        "quarter" => 25,
        _ => 0,      // 通配符，匹配其余所有情况
    }
}

fn main() {
    println!("{}", value_in_cents("dime"));
}
```

输出：

```txt
10
```

穷尽性是编译器强制检查的：漏掉一个可能的值，编译直接失败。数据带进分支时用模式解构，如第 3 节的 `IpAddr::V4(a, b, c, d)` 把四个字节分别绑定到 `a` 到 `d`。

## 5. if let 与 let else：只关心一种情况时

只处理一种模式、其他都忽略时，`match` 显得冗长。`if let` 是它的语法糖：

```rust
fn main() {
    let config_max = Some(3u8);

    if let Some(max) = config_max {
        println!("最大值配置为 {max}");
    } else {
        println!("没有配置最大值");
    }
}
```

输出：

```txt
最大值配置为 3
```

反过来，当「不匹配就该离开当前函数」时用 `let else`：

```rust
fn main() {
    let config = Some(3u8);

    let Some(max) = config else {
        return;            // None 时直接返回
    };

    println!("最大值配置为 {max}");
}
```

`let else` 是 2024 edition 推荐的写法：它把「合法值绑定」和「提前返回」分开表达，`max` 在后面的代码里始终是有效值，不需要再嵌套一层判断。

读完这一页，你能组织自己的数据类型并用 `match` 处理分支。但结构体里的 `Rectangle` 只能处理矩形——想写一个「任意能算面积的类型」共用的函数，就需要泛型与 Trait，这是下一章[泛型与 Trait](./chapter-05-generics-traits.md)的主题。
