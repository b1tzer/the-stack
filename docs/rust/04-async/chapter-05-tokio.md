---
type: explanation
level: intermediate
---

# Tokio 运行时：任务、超时与异步通道

读完这一页，你理解 tokio 运行时如何调度任务、超时与异步通道各自解决什么问题，并能用 `#[tokio::main]`、`spawn`、`timeout` 和异步通道写出常见代码。前置知识：读过[Future 与 async/await](./chapter-01-future-model.md)，理解执行器概念。

## 1. #[tokio::main] 与运行时

标准库只定义 `Future`，执行器由生态提供；以本系列成文时的 tokio 1.x 为准，它是事实上的标准运行时。`#[tokio::main]` 是一个**属性宏**，把普通的 `main` 改写成「创建运行时 + 启动异步入口」的代码：

```rust
#[tokio::main]
async fn main() {
    println!("在 tokio 运行时里执行");
}
```

运行时（runtime）由多个工作线程组成，每个线程上运行若干异步任务。默认 `#[tokio::main]` 创建**多线程运行时**；`#[tokio::main(flavor = "current_thread")]` 创建单线程运行时，适合任务只做 I/O 等待、不需要多核并行的场景。上一章讲过的 `Send` 约束，正是在多线程运行时下任务可能被迁移到其他线程才出现的。

依赖沿用[Future 一章](./chapter-01-future-model.md)的写法（`features = ["full"]`，下表功能全部启用）。按需裁剪 feature 时对照这张表：

| feature | 对应的 API |
| :-- | :-- |
| `macros` | `#[tokio::main]`、`#[tokio::test]` |
| `rt`（多线程默认入口还需 `rt-multi-thread`） | `Runtime`、`block_on`、`tokio::spawn`、`spawn_blocking` |
| `time` | `sleep`、`timeout` |
| `sync` | `mpsc`、`watch`、`Mutex` |

失败信号与回退：在运行时之外调用 `tokio::spawn`、`tokio::time::sleep` 会 panic，报错含 `there is no reactor running`——回退方式是把调用移进 `#[tokio::main]` 的 async 入口，或先手动 `Runtime::new().block_on(...)`；反过来，在异步上下文里再调用 `Runtime::block_on` 会 panic（`Cannot start a runtime from within a runtime`）——嵌套处改用 `spawn` 派生任务，`block_on` 只留在最外层同步入口。

## 2. spawn：派生独立任务

`tokio::spawn` 把 Future 交给运行时独立调度，立即返回 `JoinHandle`。任务与调用方并发执行：

```rust
#[tokio::main]
async fn main() {
    let handle = tokio::spawn(async {
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
        42
    });

    println!("任务已派生");
    let result = handle.await.unwrap();   // 等待任务完成并取返回值
    println!("结果 {result}");
}
```

输出：

```txt
任务已派生
结果 42
```

`spawn` 的任务是**并发**的独立执行流，而 `.await` 是串行等待。`handle.await` 的返回值是 `Result`：任务 panic 时得到 `Err`（与线程 `join` 一致）。`JoinHandle` 还有 `abort` 方法主动取消任务——取消的语义见上一章。

## 3. timeout：给异步操作设上限

网络请求、外部调用必须有超时。`tokio::time::timeout` 包装任意 Future：

```rust
use std::time::Duration;

async fn slow_operation() -> &'static str {
    tokio::time::sleep(Duration::from_millis(200)).await;
    "操作完成"
}

#[tokio::main]
async fn main() {
    match tokio::time::timeout(Duration::from_millis(100), slow_operation()).await {
        Ok(result) => println!("{result}"),
        Err(_) => println!("操作超时"),
    }
}
```

输出：

```txt
操作超时
```

超时后内部的 Future 被丢弃（取消），这正是上一章讲的取消点。返回 `Result<T, Elapsed>`：`Ok` 是完成值，`Err` 是超时。注意超时取消的是「等待」，如果操作已经产生了外部副作用（写了数据、发了消息），那些副作用不会回滚——超时与取消安全要一起考虑。

## 4. 异步通道：任务间通信

tokio 的 `mpsc` 与标准库同名同形，但收发是异步的——等待时不占用线程：

```rust
use tokio::sync::mpsc;

#[tokio::main]
async fn main() {
    let (tx, mut rx) = mpsc::channel(10);   // 容量 10

    let producer = tokio::spawn(async move {
        for i in 1..=3 {
            tx.send(i).await.unwrap();      // 容量满时挂起等待
            println!("已发送 {i}");
        }
    });

    while let Some(value) = rx.recv().await {
        println!("收到 {value}");
    }

    producer.await.unwrap();
}
```

输出（channel 容量未满时发送不阻塞，生产者往往先发完；顺序随调度略有不同）：

```txt
已发送 1
已发送 2
已发送 3
收到 1
收到 2
收到 3
```

`rx.recv().await` 在无消息时挂起，所有发送端关闭后返回 `None`。容量填满时 `send` 挂起等待空间，实现背压。对比标准库通道：行为相同，但异步版让等待不阻塞线程。

## 5. 同步操作与 spawn_blocking

异步线程上执行阻塞操作（CPU 密集计算、同步 I/O）会卡住整个运行时线程。规则：**CPU 密集或阻塞工作交给 `spawn_blocking`**：

```rust
#[tokio::main]
async fn main() {
    // 耗时计算放到专用线程池
    let result = tokio::task::spawn_blocking(|| {
        let mut sum = 0u64;
        for i in 0..1_000_000 {
            sum += i;
        }
        sum
    })
    .await
    .unwrap();

    println!("计算完成 {result}");
}
```

输出：

```txt
计算完成 499999500000
```

`spawn_blocking` 把闭包交给独立的阻塞线程池，不占用异步工作线程；返回值通过 `JoinHandle` 取回。反过来，同步代码里要运行异步逻辑，用 `Runtime::block_on`（第一、三章演示过）。

## 6. 其余常用件

- **`tokio::select!`**：多路等待，取消语义见上一章。
- **`tokio::sync::Mutex`**：异步锁，跨 `.await` 持锁时用（第二章的修法二）。
- **`tokio::sync::watch`**：单值广播，用于「配置更新」「停止信号」类场景。
- **`tokio::signal`**：处理进程信号（如 Ctrl+C），优雅关闭服务的入口。

读完这一页，你有了 tokio 的日常工具箱。下一章[异步生态实践](./chapter-06-ecosystem.md)回答「真实项目怎么选库、怎么组织」：生态全景、async trait 的现状与常见模式。
