---
type: explanation
level: advanced
---

# Pin 与自引用结构

读完这一页，你理解 Rust 为什么要 `Pin`、它解决什么问题，以及日常写异步代码时哪些地方会碰到它。这一章的目标是建立概念，不要求手写被钉住的结构。前置知识：读过[跨 await 的状态与 Send 约束](./chapter-02-send-across-await.md)。

## 1. 问题：移动会破坏自引用

Rust 默认所有值都可以**移动**：把一个 `struct` 从一个内存位置拷到另一个位置，只是按字节复制。这在「字段不指向自身」时无害，但遇到**自引用结构**就出问题——一个字段是指向另一个字段的指针：

```rust
struct SelfReferential {
    data: String,
    ptr: *const String,   // 指向自身的 data 字段
}
```

移动这个结构时，`data` 的字节被复制到新位置，但 `ptr` 还指向旧地址——悬垂。用**引用**构造这种结构会被借用检查禁止（`data` 和 `ptr` 的借用无法同时成立）；用裸指针则可以在完全安全的代码里把它造出来，但移动之后解引用 `ptr` 是未定义行为，写解引用代码需要 `unsafe`。所以能安全使用的自引用结构实际上不存在。

**但 async 函数的状态机恰恰是自引用结构。** 编译器把 `async fn` 拆成状态机，`.await` 暂停时，局部变量保存在状态机里；如果局部变量之间存在引用关系（例如一个变量持有另一个变量的借用，或一个 `String` 与指向它的引用并存），状态机就自引用了。这就产生矛盾：Future 必须能移动（任务在内存中搬迁、`Box` 移动），而自引用结构移动就坏。

`Pin` 的解决方案：**承诺「被钉住的值不再移动」**。

## 2. Pin 保证什么

`Pin<&mut T>`（或 `Pin<Box<T>>`）的意思是：**这个 T 的实例，从被钉住起不再被移动**。之后对它的操作只能通过 `Pin` 提供的接口进行，而这些接口在编译期保证不会把值挪走。

- 对普通类型（`Unpin`，绝大多数类型）：`Pin` 是透明的，没什么区别，因为移动它们无害。
- 对 `!Unpin` 类型（如 async 状态机）：一旦钉住，就不能再用 `&mut T` 的方式取得普通可变引用——那是移动的入口。

async 块和 `async fn` 返回的 Future 都是 `!Unpin`：它们可能是自引用的，所以执行器必须把它们钉住之后才能安全地 `poll`。

## 3. 你会在哪里碰到 Pin

日常写异步代码，Pin 出现在三类场景：

**`Box::pin` 存储不同来源的 Future。** 想用一个集合装多个 async 块，类型必须统一，Future 的具体类型各不相同，需要装箱成 trait 对象并钉住：

```rust
use std::future::Future;
use std::pin::Pin;

async fn multiply(a: i32, b: i32) -> i32 {
    a * b
}

fn main() {
    // 把不同签名的 Future 统一成一种类型存起来
    let futures: Vec<Pin<Box<dyn Future<Output = i32>>>> = vec![
        Box::pin(multiply(2, 3)),
        Box::pin(async { 10 + 1 }),
    ];

    let runtime = tokio::runtime::Runtime::new().unwrap();
    let results = runtime.block_on(async {
        let mut out = Vec::new();
        for future in futures {
            out.push(future.await);
        }
        out
    });

    println!("{results:?}");
}
```

输出：

```txt
[6, 11]
```

`Box::pin(async { ... })` 做了两件事：把 Future 放进堆（`Box`），并钉住它（`Pin`）。`Pin<Box<dyn Future<Output = i32>>>` 是「类型统一、位置固定」的 Future 集合的标准形态——这也是异步生态里最常见的长类型签名。

**`pin!` 宏就地钉住。** 想在栈上固定一个 Future（而不装箱），用 `std::pin::pin!`：

```rust
use std::pin::pin;

async fn multiply(a: i32, b: i32) -> i32 {
    a * b
}

async fn main_flow() {
    let future = pin!(multiply(4, 5));   // 钉在栈上
    let value = future.await;
    println!("{value}");
}

fn main() {
    let runtime = tokio::runtime::Runtime::new().unwrap();
    runtime.block_on(main_flow());
}
```

输出：

```txt
20
```

**`poll` 签名里的 `Pin`。** 自己实现 `Future` 或调用底层接口时，`poll(self: Pin<&mut Self>, ...)` 的 `Pin` 就是上面机制的直接体现。执行器持有的是 `Pin<&mut Future>`，poll 只能通过钉住的引用来做。

## 4. 如果 Pin 报错

`Pin` 相关的编译错误通常长这样：某个值「cannot be unpinned」或方法「requires pinning」。日常遇到时按两条处理：

- 需要存储或移动 Future 时，用 `Box::pin`（或 `pin!`）显式钉住。
- 错误常出现在 `select!`、`join!` 或自研轮询代码里——这些宏内部会以 `Pin<&mut Future>` 的形式轮询传入的 Future。要在循环里跨轮复用同一个 Future，得拿到它的 `&mut`：`Unpin` 类型直接传 `&mut` 就行，async 状态机是 `!Unpin`，要先用 `pin!`（或 `Box::pin`）固定住再复用（见下一章取消安全里的模式）。

`Unpin` 是一个自动 Trait：类型的所有字段都可安全移动，类型就自动是 `Unpin`。async 状态机之所以 `!Unpin`，正是因为其中可能有自引用。普通数据（`i32`、`String`、`Vec`）都是 `Unpin`，所以你在同步代码里永远感觉不到 Pin 的存在——它只为「位置敏感」的类型存在。

## 5. 小结

`Pin` 是异步 Rust 里「理解成本高、日常接触面小」的机制：async 状态机可能是自引用的，移动会破坏它；`Pin` 用类型系统承诺「钉住后不再移动」，让执行器能安全轮询。你不需要实现它，只需要认识它的三个现身地点——`Box::pin`、`pin!`、`poll` 签名。

读完这一页，你理解了 Pin 的来龙去脉。下一个异步专属的坑更贴近业务逻辑：`select!` 里被取消的分支可能丢数据，也就是[取消安全](./chapter-04-cancellation.md)。
