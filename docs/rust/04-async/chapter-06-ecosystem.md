---
type: explanation
level: intermediate
---

# 异步生态实践：trait、任务集与选库

读完这一页，你能在 Trait 里写异步方法、用任务集管理并发的上限，并知道生态里各层 crate 的分工。前置知识：读过[Tokio 运行时](./chapter-05-tokio.md)和[Trait 对象](../03-types-ownership-deep/chapter-03-trait-objects.md)。

## 1. async fn in trait

很长一段时间里，Trait 不能包含异步方法，只能借助 async-trait crate 用宏间接实现。**Rust 1.75 起，`async fn` 在 Trait 里直接可用**：

```rust
trait Fetcher {
    async fn fetch(&self, id: u32) -> String;
}

struct LocalFetcher;

impl Fetcher for LocalFetcher {
    async fn fetch(&self, id: u32) -> String {
        format!("本地数据 {id}")
    }
}

#[tokio::main]
async fn main() {
    let fetcher = LocalFetcher;
    println!("{}", fetcher.fetch(1).await);
}
```

输出：

```txt
本地数据 1
```

实现者按普通 Trait 方法的方式写，函数体照常用 `.await`。调用方用**泛型参数**接收实现者时，原生 `async fn` 直接可用；但含 `async fn` 的 Trait **不是对象安全的**，不能用于 `dyn Fetcher`（编译报 E0038）。需要 Trait 对象时，把返回类型显式写成装箱的 Future：

```rust
use std::future::Future;
use std::pin::Pin;

trait DynFetcher {
    fn fetch(&self, id: u32) -> Pin<Box<dyn Future<Output = String> + Send + '_>>;
}

impl DynFetcher for LocalFetcher {
    fn fetch(&self, id: u32) -> Pin<Box<dyn Future<Output = String> + Send + '_>> {
        Box::pin(async move { format!("本地数据 {id}") })
    }
}
```

这正是 async-trait 宏生成的形状。多数服务端场景用泛型参数接收实现者，不需要这些标注。

旧的 async-trait crate 仍然常见于存量代码，阅读时知道它是 1.75 之前的替代方案即可；新代码在泛型场景直接用原生语法，需要 trait 对象时再用 async-trait 或手写上面的装箱返回类型。

## 2. async 闭包

**Rust 1.85 起**，闭包也能是异步的，语法是在 `||` 前加 `async`：

```rust
#[tokio::main]
async fn main() {
    let double = async |x: i32| x * 2;

    let result = double(21).await;
    println!("{result}");
}
```

输出：

```txt
42
```

`async ||` 返回一个 Future，同样惰性——必须 `.await` 才执行。捕获环境的方式与普通闭包一致（借用、可变借用或 `move`）。异步闭包主要用于把「带参数的异步操作」作为值传递，比如给集合的 `map` 传入异步变换——注意 `map` 只产出一串 Future，此时还没执行；要真正并发收集结果，还要配合 `buffer_unordered`、`join_all` 这类组合子。

## 3. 生态分层

异步生态围绕 tokio 分层，按「离业务远近」选库：

| 层次 | crate | 用途 |
| :-- | :-- | :-- |
| 运行时 | `tokio` | 执行器、定时器、异步 I/O、通道、锁 |
| 基础库 | `futures` | Future 组合子、`Stream` 工具，tokio 未覆盖的通用件 |
| 网络 | `hyper`（HTTP 实现）、`reqwest`（HTTP 客户端）、`axum`（Web 框架） | 服务端/客户端 HTTP |
| 数据 | `sqlx`（SQL 异步）、`redis`（异步客户端） | 数据库与缓存 |
| 流处理 | `tokio-stream`、`async-stream` | `Stream` 适配器与流生成 |

选库的原则与同步生态一致：先看 tokio 自带能力，再上生态。就本系列成文时的 tokio 1.x 生态而言，`reqwest` 覆盖绝大多数 HTTP 客户端需求，`axum` 是主流的服务端框架选择之一。本页不展开具体框架用法，它们各自有完善的官方文档。

## 4. 并发上限：JoinSet 与 Semaphore

两个工具控制「同时进行的任务数量」：

**`JoinSet`：一批任务，按完成顺序回收。** `spawn` 的裸任务散落在各处难以追踪；`JoinSet` 把相关任务收进一个集合，逐个等待完成：

```rust
use tokio::task::JoinSet;

#[tokio::main]
async fn main() {
    let mut tasks = JoinSet::new();

    for i in 0..5 {
        tasks.spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(60 - i * 10)).await;
            i
        });
    }

    // 按完成顺序回收，先完成的先出来
    while let Some(result) = tasks.join_next().await {
        println!("任务完成：{}", result.unwrap());
    }
}
```

输出（睡得最少的先完成，按完成顺序回收）：

```txt
任务完成：4
任务完成：3
任务完成：2
任务完成：1
任务完成：0
```

`JoinSet` 常见于「对每个输入派生一个任务、全部完成后汇总」的模式，替代手写的 `Vec<JoinHandle>`。它没有并发上限，与 `spawn` 一样来者不拒。

**`Semaphore`：限制同时执行的任务数。** 下游系统有承载上限时（比如数据库连接数），用信号量把并发压到安全水位：

```rust
use std::sync::Arc;
use tokio::sync::Semaphore;

async fn limited_work(semaphore: Arc<Semaphore>, i: u32) {
    let _permit = semaphore.acquire().await.unwrap();  // 拿不到许可就挂起
    println!("任务 {i} 获得许可");
    tokio::time::sleep(std::time::Duration::from_millis(50)).await;
    println!("任务 {i} 完成");
}

#[tokio::main]
async fn main() {
    let semaphore = Arc::new(Semaphore::new(2));   // 同时最多 2 个

    let mut handles = vec![];
    for i in 0..4 {
        let semaphore = Arc::clone(&semaphore);
        handles.push(tokio::spawn(limited_work(semaphore, i)));  // Arc 移入任务，满足 'static
    }
    for handle in handles {
        handle.await.unwrap();
    }
}
```

输出（前两个获得许可，后两个等待前一批释放；同批内的先后随调度变化）：

```txt
任务 0 获得许可
任务 1 获得许可
任务 1 完成
任务 0 完成
任务 2 获得许可
任务 3 获得许可
任务 3 完成
任务 2 完成
```

`_permit` 持有许可，离开作用域自动归还——与锁的 RAII 一致。信号量是「保护外部资源」的惯用工具：外部并发上限不在你的锁控制范围内，只能自己限制请求速率。

## 5. 异步与同步代码的边界

真实项目里同步与异步代码并存，边界处的规则只有两条：

- **同步调用异步**：需要运行时（`Runtime::block_on`），且避免在异步上下文中再调它（会 panic 或死锁）。
- **异步调用阻塞代码**：用 `spawn_blocking`（上一章），否则阻塞工作线程。

组织上的常见做法：核心逻辑写成与运行时无关的纯函数（可同步测试），异步层只做编排与 I/O。这样大部分代码不依赖 tokio，也更容易测试。

读完这一页，04 异步系列六章全部结束：执行模型、Send 约束、Pin、取消安全、Tokio 工具箱、生态实践。你已经覆盖了异步 Rust 的全部核心门槛。接下来可以进入[工程实践](../05-engineering/chapter-01-compile-time.md)系列解决「项目变大之后」的问题，或用[实战项目](../06-projects/chapter-03-async-server.md)里的异步 HTTP 服务把本章知识组装成完整程序。
