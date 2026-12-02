---
type: explanation
level: intermediate
---

# Future 与 async/await：执行模型

读完这一页，你理解 `async fn` 与 `Future` 的关系、`.await` 真正做了什么、为什么 Future 是惰性的，以及执行器在其中扮演的角色。这是异步系列的起点。前置知识：读过[线程并发](../03-types-ownership-deep/chapter-04-threads.md)，理解 `Send`/`Sync`。

## 1. async fn 返回的是 Future

`async fn` 看起来像普通函数，但它返回的是 **`Future`**——一个「未来某刻产出值的计算」。调用 `async fn` 不执行任何函数体，只是构造了这个计算：

```rust
async fn fetch_data() -> i32 {
    42
}

fn main() {
    let future = fetch_data();   // 只构造 Future，不执行
    println!("Future 已创建");
    // 没有人驱动它，函数体从未运行
}
```

输出：

```txt
Future 已创建
```

`fetch_data()` 的返回类型不是 `i32`，而是 `impl Future<Output = i32>`。想让函数体真正运行，必须**驱动**这个 Future——这就是 `.await` 和执行器的职责。

## 2. .await 与状态机

`.await` 驱动 Future 直到完成，取出它的输出。把上面的例子放进一个异步入口运行。本章起的示例要用 tokio，先在 `Cargo.toml` 加上依赖：

```toml
[dependencies]
tokio = { version = "1", features = ["full"] }
```

`full` 一次性打开运行时、时间、通道等全部功能，后文的 `Runtime`、`sleep`、`join!` 都来自它。

```rust
async fn fetch_data() -> i32 {
    42
}

async fn run() {
    let value = fetch_data().await;   // 驱动 fetch_data 完成，取到 42
    println!("拿到 {value}");
}

fn main() {
    let runtime = tokio::runtime::Runtime::new().unwrap();
    runtime.block_on(run());          // 执行器驱动最外层 Future
}
```

输出：

```txt
拿到 42
```

`runtime.block_on` 扮演**执行器**：它反复轮询（poll）传入的 Future，直到完成。关键在 `.await` 的机制——编译器把 `async fn` 拆成一个**状态机**：

- 每个 `.await` 点是一个状态边界。
- 函数暂停时，所有还在用的局部变量被保存在状态机里。
- 被 `.await` 的 Future 完成后，函数从暂停处继续。

一个异步函数里可以 `await` 多个异步调用，每个 `.await` 都让出控制权。这让单线程也能并发处理多个任务：一个任务在等 I/O 时挂起，执行器去驱动另一个任务。

## 3. Future 是惰性的

Future 的惰性带来一个常见意外：**不 await，就不执行**。下面的代码不会运行 `do_work` 的函数体——「开始工作」打不出来：

```rust
async fn do_work() {
    println!("开始工作");
}

async fn run() {
    let future = do_work();   // 构造了，但没有 await
    println!("构造完毕");
    // future 在这里被丢弃，函数体从未运行
}
```

程序输出只有「构造完毕」。这个特性与一些语言的 Promise 不同（Promise 创建即执行），也是新手最容易踩的坑：忘了写 `.await`，代码编译通过（有时带个未使用警告）但逻辑静默缺失。

## 4. 并发：多个 Future 同时推进

`.await` 是串行等待。要让多个 Future **同时**推进，用 `tokio::join!`：

```rust
async fn slow_task(name: &str, ms: u64) {
    tokio::time::sleep(std::time::Duration::from_millis(ms)).await;
    println!("{name} 完成");
}

async fn run() {
    // 两个任务并发：总耗时约 200ms，而不是 300ms
    tokio::join!(
        slow_task("任务 A", 200),
        slow_task("任务 B", 100),
    );
}

fn main() {
    let runtime = tokio::runtime::Runtime::new().unwrap();
    runtime.block_on(run());
}
```

输出：

```txt
任务 B 完成
任务 A 完成
```

`join!` 同时轮询所有传入的 Future：任务 B 先睡完先打印，任务 A 随后。总耗时由最慢的任务决定。`sleep` 是异步的等待——挂起期间执行器可以驱动其他任务。从单个任务的视角看，异步并发的本质是**一段可暂停、可恢复的执行流**：在单线程运行时下，它表现为同一个线程上多段互相穿插的执行流；tokio 默认的多线程运行时会把任务分散到多个线程，但每个任务的推进方式不变（见[Tokio 运行时](./chapter-05-tokio.md)一章）。

对比上一章的线程：线程是操作系统调度的执行单元，切换由内核完成；异步任务是**协作式**的，只在 `.await` 处主动让出。因此异步适合大量 I/O 等待的场景（网络服务同时处理成千上万连接），而 CPU 密集计算应该用线程或 `spawn_blocking`（[Tokio 运行时](./chapter-05-tokio.md)一章会讲）。

## 5. 谁在轮询：执行器与 Future trait

`Future` 是标准库里的 Trait，核心方法只有一个 `poll`。执行器在循环里对任务调用 `poll`：

- `poll` 返回 `Pending`：任务还没就绪，执行器记录下唤醒方式，转去驱动别的任务。
- `poll` 返回 `Ready(value)`：任务完成，取出结果。

异步 I/O 之所以高效，是因为 `poll` 不会阻塞：数据没到时立刻返回 `Pending`，等操作系统通知「数据到了」再唤醒任务。这一切对应用开发者透明——你写 `async`/`.await`，执行器处理轮询与唤醒。

标准库只定义 `Future` Trait，**不提供执行器**。执行器由生态提供（tokio 是最主流的选择），这也是异步 Rust「语言内置语法、生态提供运行时」的设计。

读完这一页，你理解了异步的执行模型。`.await` 点同时是「函数暂停」的位置，这引出异步最大的约束——暂停时还活着的变量必须能安全保存，也就是 `Send` 约束，下一章[跨 await 的状态与 Send 约束](./chapter-02-send-across-await.md)展开。
