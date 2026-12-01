---
type: explanation
level: advanced
---

# 取消安全：每个 await 都是取消点

读完这一页，你理解 Future 被取消时会发生什么、`select!` 如何静默丢弃工作，并能用「先检查后发送」等模式写出取消安全的代码。前置知识：读过[Pin 与自引用结构](./chapter-03-pin.md)，用过 `select!` 或理解它的作用。

## 1. 取消从哪里来

异步 Rust 没有显式的「取消」API——**丢弃一个 Future 就是取消它**：

- `select!` 里没被选中的分支，其 Future 被丢弃。
- `tokio::time::timeout` 超时后，内部 Future 被丢弃。
- 任务被 `JoinHandle::abort` 或运行时关闭时，正在执行的 Future 被丢弃。

Future 被丢弃时，它的状态机当场终止：已保存的局部变量按析构规则清理，**代码从当前暂停点直接消失**，不执行任何收尾逻辑。因此每个 `.await` 都是潜在的取消点——任务可能在这里被永久打断。

## 2. 丢数据：select! 里最经典的坑

看这个常见的任务骨架：一个循环里既发送消息，又监听停止信号：

```rust
use tokio::sync::mpsc;

#[tokio::main]
async fn main() {
    let (tx, mut rx) = mpsc::channel::<i32>(10);
    tx.send(1).await.unwrap();   // 预置一条消息，让 recv 分支就绪
    let message = 42;

    tokio::select! {
        received = rx.recv() => println!("收到 {received:?}"),
        sent = tx.send(message) => println!("发送 42 结果 {sent:?}"),
    }
}
```

两个分支都立即就绪，`select!` **随机**选择其中一个执行，另一个被丢弃。运行多次会出现两种输出：

```txt
收到 Some(1)
```

```txt
发送 42 结果 Ok(())
```

第一种输出暴露了问题：`message` 已经被**移动**进 `tx.send(message)` 构造的 Future 里，而该分支被丢弃时，消息随 Future 一起消失——**42 既没有发出，也无法收回**。如果这段循环代码在真实服务里，被取消的就是一条业务消息，且默认不留任何日志。

这种「取消会导致外部可观察的状态丢失或不一致」的代码就是**取消不安全**的。与之相对的「取消安全」代码：取消后系统状态与从未执行过一样，无副作用残留。

## 3. 什么操作是取消安全的

判断标准：**如果某个 Future 在任何暂停点被丢弃，对外部造成的影响与它从未被调用一样，它就是取消安全的。**

- 取消安全的：`sleep`（没做任何事）、读一个值并返回、`Vec::push` 完成后的代码。
- 取消不安全的：`tx.send(message)`（消息已取走但可能没送出）、从 `Vec` 弹出一个元素后 await（元素已弹出，取消就丢了）、持有锁跨 await（锁可能已改变状态）。

需要特别小心的是「**先取出、后发送**」两步操作：取出那一步已经消耗了数据，`.await` 的取消会让数据卡在中间的虚无里。

## 4. 修复模式

**模式一：取消点之前完成副作用。** 把「会取走数据的操作」放在 `select!` 之外，用非阻塞接口先检查：

```rust
use tokio::sync::mpsc;

#[tokio::main]
async fn main() {
    let (tx, mut rx) = mpsc::channel::<i32>(10);
    tx.send(1).await.unwrap();

    // 先检查有没有待处理的消息；没有才进入发送
    if let Ok(value) = rx.try_recv() {
        println!("收到 {value}");
    } else {
        let message = 42;
        println!("发送结果 {:?}", tx.send(message).await);
    }
}
```

`try_recv` 是同步检查，不引入取消点。发送路径上没有 `select!`，消息不会被丢弃。代价是牺牲了一点「同时等待」的并发性——这里的判断是：数据完整性比多等一个来回重要。

**模式二：循环外创建 Future，跨轮次复用。** 需要「边等信号边干活」时，把等待信号的 Future 在**循环外**创建并钉住，而不是每轮重建：

```rust
use tokio::sync::watch;

#[tokio::main]
async fn main() {
    let (_tx, mut rx) = watch::channel(false);
    let mut signal = std::pin::pin!(rx.changed());   // 循环外创建并钉住

    for i in 1..=3 {
        tokio::select! {
            _ = &mut signal => {
                println!("收到信号变化，退出");
                break;
            }
            _ = tokio::time::sleep(std::time::Duration::from_millis(10)) => {
                println!("信号未变，处理任务 {i}");
            }
        }
    }
}
```

输出：

```txt
信号未变，处理任务 1
信号未变，处理任务 2
信号未变，处理任务 3
```

`signal` 的 Future 在循环外创建一次，每轮 `select!` 复用同一个。如果把它写成 `_ = rx.changed()` 放进 `select!` 分支，每轮都会**重建**一个新的等待 Future——上一轮的等待进度被取消，`watch` 通道「错过了就错过了」，重建后的 Future 只等下一次变化，中间到达的信号永久丢失。这个模式在「轮询外部数据源」「等待配置更新」类任务里反复出现，值得记住。

**模式三：库提供的原子替代。** 很多取消不安全的 API 有对应的安全版本：tokio 的 `Sender::reserve` 先预约发送额度（不消费消息），预约成功后再发送；`watch` 通道的 `changed` 天然支持重复等待。选 API 时优先「操作本身原子」的版本。

## 5. 排查与预防

取消安全的问题特征是**难以复现**：只在 `select!` 恰好多分支就绪、或超时恰好触发时出现，测试里可能永远碰不到。预防靠代码审查习惯：

- 找出每个 `.await`，问一句「如果在这里取消，哪些局部变量的状态会丢？」。
- `select!` 的每个分支单独检查：分支的 Future 如果半途取消，副作用是什么。
- 对「先取出后发送」的两步操作，改写成「先检查后发送」，或使用库的原子 API。

官方异步工作组把取消安全列为异步 Rust 的核心设计问题之一，它的长期解法（作用域任务、显式取消语义）还在演进。当下写代码，靠的是上面这些模式与对「取消点」的敏感。

读完这一页，你掌握了异步 Rust 最隐蔽的坑。下一章[Tokio 运行时](./chapter-05-tokio.md)回到日常工具箱：任务、通道、超时与信号的具体用法。
