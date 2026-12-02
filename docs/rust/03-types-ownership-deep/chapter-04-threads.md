---
type: explanation
level: intermediate
---

# 线程并发：Send、Sync、通道与锁

读完这一页，你能创建线程、在线程间传递数据与共享状态，并理解 `Send` 和 `Sync` 如何把「是否线程安全」变成编译期检查。这一章是异步系列的前置。前置知识：读过[智能指针与内部可变性](./chapter-02-smart-pointers.md)和[Trait 对象](./chapter-03-trait-objects.md)。

## 1. 创建线程与等待结果

`std::thread::spawn` 创建线程，返回 `JoinHandle`；`join` 阻塞等待线程结束：

```rust
use std::thread;
use std::time::Duration;

fn main() {
    let handle = thread::spawn(|| {
        thread::sleep(Duration::from_millis(50));
        println!("工作线程完成");
    });

    println!("主线程继续执行");
    handle.join().unwrap();   // 等待工作线程结束
}
```

输出（通常顺序如此：主线程先打印、再 join 等待；具体顺序仍可能随调度变化）：

```txt
主线程继续执行
工作线程完成
```

`join` 返回 `Result`：线程 panic 时得到 `Err`，正常结束得到 `Ok(返回值)`。

把数据交给线程用 `move` 闭包——强制闭包取得捕获变量的所有权：

```rust
use std::thread;

fn main() {
    let message = String::from("交给线程的数据");

    let handle = thread::spawn(move || {
        println!("{message}");
    });

    handle.join().unwrap();
    // println!("{message}"); // 编译错误：message 已经移进线程
}
```

输出：

```txt
交给线程的数据
```

`move` 在这里必须写：`thread::spawn` 要求闭包满足 `'static`——闭包不能借用任何可能提前消失的数据。`message` 是主线程的局部变量，只借用它会让闭包不满足 `'static`，编译器直接拒绝；`move` 让闭包取得所有权，子线程拿到的数据就与主线程的退出顺序无关。如果捕获的本来就是 `'static` 数据（如字符串字面量），`move` 可以省略。

## 2. Send 与 Sync：编译期的线程安全标记

Rust 把「类型能否安全跨线程」编码成两个**标记 Trait**：

- **`Send`**：该类型的值可以**转移**给另一个线程（所有权可以跨线程移动）。大多数类型都是 `Send`；例外如 `Rc`——它的计数不是原子的，两个线程同时修改计数会出错，因此 `Rc` 不是 `Send`。
- **`Sync`**：该类型的**引用**可以安全地被多个线程同时使用。`Mutex<T>` 是 `Sync`（内部有锁保护），`Cell<T>` 不是（它的运行时检查不适用于并发）。

这两个 Trait 都不需要你手动实现——它们是**自动实现的 auto trait（自动 Trait）**，不是 `#[derive]` 派生出来的：类型的所有字段都是 `Send`，类型就自动是 `Send`。编译器在 `thread::spawn` 处检查闭包捕获的类型，不符合直接编译错误。

这带来的实际效果：**数据竞争在编译期被排除**。把 `Rc` 交给线程的代码根本无法编译；在不使用 unsafe 的安全 Rust 范围内，你编译通过的并发代码不会出现「两个线程同时读写一块内存」的数据竞争——unsafe 代码能绕过这些检查，边界在下一章讲。注意这不等于没有并发 bug——死锁、逻辑竞态依然可能发生，只是内存层面的数据竞争被排除了。

## 3. 通道：线程间传递消息

标准库的 `mpsc` 通道（multiple producer, single consumer）用于线程间传值。`Sender` 可以克隆多个，`Receiver` 只有一个：

```rust
use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();

    for i in 0..3 {
        let tx = tx.clone();
        thread::spawn(move || {
            tx.send(i).unwrap();
        });
    }
    drop(tx);   // 关闭原始发送端，让接收端知道发送结束

    for received in rx {
        println!("收到 {received}");
    }
}
```

输出（顺序不定，但三个值都会出现）：

```txt
收到 0
收到 1
收到 2
```

几个要点：

- `send` 把值的所有权移进通道，`recv` 取走——通道传递的是所有权，不会出现共享。
- `drop(tx)` 关闭发送端。接收端迭代通道直到**所有**发送端关闭才结束；不关闭原始 `tx`，循环会永远等待。
- `send` 在接收端已关闭时返回 `Err`，示例里用 `unwrap` 忽略了这个可能（演示代码的取舍，生产代码应处理）。

「通过消息传递来共享内存」是 Rust 并发社区推崇的风格：所有权随消息移动，天然避免共享可变状态。

## 4. 共享状态：Mutex 与 Arc

有些场景必须共享可变状态（比如计数器）。组合是 `Arc<Mutex<T>>`：`Arc` 让多个线程共享所有权，`Mutex` 保护内部的修改：

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let counter = Arc::new(Mutex::new(0));
    let mut handles = vec![];

    for _ in 0..8 {
        let counter = Arc::clone(&counter);
        handles.push(thread::spawn(move || {
            let mut num = counter.lock().unwrap();
            *num += 1;
        }));   // 锁在 num 离开作用域时自动释放
    }

    for handle in handles {
        handle.join().unwrap();
    }

    println!("最终计数：{}", *counter.lock().unwrap());
}
```

输出：

```txt
最终计数：8
```

`lock()` 阻塞等待锁可用，返回 `Result<MutexGuard, _>`——锁被毒化（持有锁的线程 panic）时得到 `Err`。`MutexGuard` 离开作用域自动解锁，不需要手动 `unlock`。因为 `Mutex<T>` 是 `Sync`、`Arc<T: Send+Sync>` 是 `Send`，这个组合能通过编译器的线程安全检查。

与 `RefCell` 的对比在上一章提过：`RefCell` 的运行时借用检查在并发下不够（检查与修改之间可能被抢占），所以跨线程用 `Mutex`，它用阻塞等待保证同一时刻只有一个线程进入临界区。

## 5. 并发 bug 的剩余空间

编译器排除了数据竞争，剩下的并发问题需要你自己处理：

- **死锁**：两个锁以不同顺序获取，互相等待。修法是固定加锁顺序或减小锁粒度。
- **逻辑竞态**：结果依赖线程调度顺序，比如「先检查后修改」跨越了锁边界。
- **性能**：锁竞争激烈时大量线程阻塞，吞吐下降。手段是无锁结构（`AtomicU64` 等原子类型）、读写锁 `RwLock`（读多写少场景）、或把任务拆给多个通道。

读完这一页，你掌握了 Rust 线程并发的基本盘：`spawn` 建线程、`mpsc` 传消息、`Arc<Mutex<T>>` 共享状态、`Send`/`Sync` 保证内存安全。接下来进入本系列后半部分——[unsafe 与 FFI](./chapter-05-unsafe-ffi.md)讲安全 Rust 与外部世界的边界。
