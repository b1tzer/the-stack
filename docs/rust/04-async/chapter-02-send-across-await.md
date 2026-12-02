---
type: explanation
level: intermediate
---

# 跨 await 的状态与 Send 约束

读完这一页，你能读懂「future 不能跨线程发送」类编译错误的成因，并知道三类修法——缩小作用域、使用异步锁、跨 await 只保存可发送的数据——各自何时使用。前置知识：读过[Future 与 async/await](./chapter-01-future-model.md)和[线程并发](../03-types-ownership-deep/chapter-04-threads.md)里的 `Send`/`Sync`。

## 1. await 点保存了什么

上一章说过：每个 `.await` 都是暂停点，暂停期间还在用的局部变量保存在 Future 的状态机里。tokio 的多线程运行时默认要求任务可以**在多个工作线程之间迁移**——一个任务在某个 `.await` 挂起后，可能被另一个线程唤醒继续。这意味着：**当任务要被 spawn 到多线程运行时（Future 需要 `Send`），跨 `.await` 存活的所有变量都必须是 `Send`。**

编译错误信息通常形如「future cannot be sent between threads safely」，括号里会指出是哪个变量不满足。最常见的踩坑者是标准库的 `MutexGuard`：

```rust
use std::sync::Mutex;

async fn bad_task(shared: &Mutex<i32>) {
    let guard = shared.lock().unwrap();  // MutexGuard 不是 Send
    tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    println!("{}", *guard);              // guard 跨过了 await
}
```

这段代码在 `tokio::spawn` 里无法编译：`MutexGuard` 不能跨线程移动，而它存活于 `.await` 前后。原因很实在——锁的持有者与释放者必须是同一线程（操作系统层面的锁语义），任务被迁移到别的线程后无法正确释放。

注意这个错误只出现在「任务可能被迁移」的上下文（`tokio::spawn` 到多线程运行时）。同一个 async 块直接 `block_on` 运行是单线程的，没有迁移，就不会报错。这解释了为什么这类问题常常在代码「改成 spawn 之后」才暴露。

## 2. 修复一：缩小锁的作用域

如果 `.await` 不需要持有锁，就把锁的存活范围限制在 await 之前：

```rust
use std::sync::Mutex;

async fn good_task(shared: &Mutex<i32>) {
    let value = {
        let guard = shared.lock().unwrap();
        *guard                    // 取出值，guard 在此结束
    };
    tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    println!("{value}");          // await 之后只用一个普通的 i32
}
```

锁只在需要它保护的临界区里存活，`.await` 时不持有。这是首选修法：锁的持有时间本来就该尽量短。

## 3. 修复二：使用异步锁

必须跨 `.await` 持有锁时（例如等待期间要保持一致性），用 tokio 的异步锁 `tokio::sync::Mutex`：

```rust
use tokio::sync::Mutex;

async fn async_lock_task(shared: &Mutex<i32>) {
    let mut guard = shared.lock().await;   // 异步加锁，本身会挂起
    *guard += 1;
    tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    println!("持有锁完成 {guard}");
}
```

异步锁的 guard 是 `Send` 的，可以跨 `.await`。但它的代价也明确：等待锁的任务挂起而不是阻塞线程，锁的调度开销比标准锁大。所以**能不用就不用**——只在线程锁无法表达（必须跨 await 持锁）时才用，否则优先修法一。

## 4. 修复三：拆出非 Send 的部分

有时问题是「非 Send 的东西混进了异步流程」，比如本地使用 `Rc`、`RefCell`（都只在单线程安全）。它们即使不直接跨线程，也会让整个 Future 失去 `Send`：

```rust
use std::rc::Rc;

async fn build_data() -> Rc<String> {
    let shared = Rc::new(String::from("本地数据"));
    // 挂起期间 shared 还活着，被保存进 build_data 的 Future 状态机
    tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    shared
}

async fn task() {
    let data = build_data().await;  // task 的状态机里保存着含 Rc 的 build_data
    println!("{data}");
}
```

`build_data` 在 `.await` 挂起时仍持有 `Rc`，所以它的 Future 不是 `Send`；`task` 等待的正是这个 Future，状态机里嵌着它，`task` 也随之失去 `Send`——被 `tokio::spawn` 到多线程运行时时报错。修法是把非 Send 的部分隔离在**同步函数**里：await 只返回最终的可发送值（如 `String`），让 `Rc` 留在异步函数之外：

```rust
fn build_data_sync() -> String {
    let shared = Rc::new(String::from("本地数据"));
    let clone = Rc::clone(&shared);
    clone.to_string()
}

async fn task() {
    let data = build_data_sync();  // 同步函数，不进入状态机
    println!("{data}");
}
```

## 5. 判断流程

遇到「future cannot be sent between threads safely」时，按这个顺序排查：

1. 读错误信息的第二段，找到被点名的类型（通常是 `MutexGuard`、`Rc`、裸指针）。
2. 问：这个值真的需要跨 `.await` 存活吗？不需要 → 修法一（缩小作用域）。
3. 需要，且是锁 → 修法二（异步锁），确认锁粒度已经最小。
4. 需要，且不是锁 → 修法三：把非 Send 操作挪出异步函数，让状态机里只有可发送的值。

这是异步 Rust 最常见的入门门槛之一。它本质上是好事的信号：编译器替你把「这个任务将来可能被挪到别的线程」这件事检查过了。

读完这一页，你能处理 Send 约束了。与它紧密相关的下一个门槛是 `Pin`——为什么 Future 会被「钉住」，下一章[Pin 与自引用结构](./chapter-03-pin.md)展开。
