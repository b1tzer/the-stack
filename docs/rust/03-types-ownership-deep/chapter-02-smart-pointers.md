---
type: explanation
level: intermediate
---

# 智能指针与内部可变性

读完这一页，你能用 `Box` 在堆上分配数据、用 `Rc`/`Arc` 共享所有权、用 `RefCell` 获得运行时的借用检查，并理解它们各自放宽了所有权规则的哪一条。前置知识：读过[引用与借用](../02-language-core/chapter-03-borrowing.md)和[生命周期](./chapter-01-lifetimes.md)。

## 1. Box：把值移到堆上

`Box<T>` 把值放进堆上分配的空间，栈上只留一个指针。它不改变所有权规则——数据依然只有一个所有者，只是存放位置变了。

三个典型用途：

**类型大小在编译期不可知。** 递归类型的大小无法确定（`List` 里嵌套 `List`），用 `Box` 切断递归：

```rust
enum List {
    Node(i32, Box<List>),
    End,
}

use List::{End, Node};

fn main() {
    let list = Node(1, Box::new(Node(2, Box::new(End))));
    let Node(first, rest) = list else { return };
    let Node(second, _) = *rest else { return };
    println!("{first} {second}");
}
```

输出：

```txt
1 2
```

`List` 的大小 = 枚举最大变体 `Node(i32, Box<List>)` 的大小，其中 `Box<List>` 只占一个指针，递归终止。

**转移大值的所有权而不复制数据。** 把大的 `Vec` 装进 `Box` 后，移动 `Box` 只拷贝指针，不拷贝堆上的数据。

**trait 对象。** `Box<dyn Trait>` 存放「实现了某 Trait 的任意类型」，在下一章展开。

## 2. Deref：像引用一样使用

智能指针实现了 `Deref`，解引用操作会穿透到内部值：

```rust
fn main() {
    let x = Box::new(5);
    let y = *x;       // 解引用拿到内部值
    println!("{y}");
}
```

输出：

```txt
5
```

编译器还会自动插入解引用（称为解引用强制转换），所以 `Box<String>` 可以直接调用 `String` 的方法，也可以直接传给接受 `&str` 的函数。这让智能指针的使用体验接近普通引用。

## 3. Drop：离开作用域时执行清理

`Drop` trait 定义析构逻辑，值离开作用域时自动执行。`Box` 在此时释放堆内存，`File` 关闭文件，锁释放。你也可以自定义：

```rust
struct Guard;

impl Drop for Guard {
    fn drop(&mut self) {
        println!("Guard 被释放");
    }
}

fn main() {
    let _g = Guard;
    println!("离开 main 前");
}
```

输出：

```txt
离开 main 前
Guard 被释放
```

析构顺序是声明的逆序。注意不应显式调用 `drop`（能编译，但会与作用域结束时的析构凑成二次析构），要提前释放用标准库函数 `std::mem::drop(value)`，它只是把值移走，让其正常析构。

## 4. Rc 与 Arc：共享所有权

所有权规则「每个值只有一个所有者」在需要共享的场景太严格：多个对象同时引用同一份数据，且不明确谁最后用完。`Rc<T>`（reference counting）用**引用计数**放宽这条规则：每次 `clone` 计数加一，每次析构减一，计数归零时释放数据。

```rust
use std::rc::Rc;

fn main() {
    let shared = Rc::new(String::from("共享的文本"));
    let a = Rc::clone(&shared);   // 计数 2
    let b = Rc::clone(&shared);   // 计数 3

    println!("{} 个引用", Rc::strong_count(&shared));
    println!("{a} {b}");
}
```

输出：

```txt
3 个引用
共享的文本 共享的文本
```

注意 `Rc::clone` 增加计数但不复制数据，这是它与 `String::clone` 的本质区别。

`Rc` 只允许只读共享（配合内部可变性如 `RefCell` 时，可获得可变共享，见下一节），且计数操作不是原子的——**`Rc` 不能跨线程**。跨线程共享用 `Arc<T>`（atomic reference counting），用法几乎相同：

```rust
use std::sync::Arc;
use std::thread;

fn main() {
    let shared = Arc::new(String::from("跨线程共享"));
    let mut handles = vec![];

    for i in 0..3 {
        let clone = Arc::clone(&shared);
        handles.push(thread::spawn(move || {
            println!("线程 {i} 读到 {clone}");
        }));
    }

    for handle in handles {
        handle.join().unwrap();
    }
}
```

输出（线程顺序不定）：

```txt
线程 0 读到 跨线程共享
线程 1 读到 跨线程共享
线程 2 读到 跨线程共享
```

引用计数有代价：每次 `clone` 和析构都要原子增减，`Arc` 比 `Rc` 略慢。此外计数只能回收数据，无法回收**循环引用**——`a` 指向 `b`、`b` 指向 `a` 时计数永不归零，造成内存泄漏。解法是用 `Weak`（弱引用）打断循环，它不增加计数，使用前要升级成 `Rc`/`Arc` 并检查数据是否还在。

## 5. RefCell：运行时的借用检查

借用规则「多读或单写」由编译器在**编译期**检查，这要求检查发生在能静态分析的场景。`RefCell<T>` 把同样的规则挪到**运行时**：编译期放行，运行到违规处直接 panic。

`RefCell` 解决的是「数据不可变但需要被修改」的冲突，常见于两个组合：

**`Rc<RefCell<T>>`：多个所有者共享可变数据。** 这是单线程下共享可变状态的惯用写法：

```rust
use std::cell::RefCell;
use std::rc::Rc;

fn main() {
    let counter = Rc::new(RefCell::new(0));

    let c1 = Rc::clone(&counter);
    let c2 = Rc::clone(&counter);

    *c1.borrow_mut() += 1;
    *c2.borrow_mut() += 2;

    println!("计数：{}", counter.borrow());
}
```

输出：

```txt
计数：3
```

`borrow_mut()` 返回可变借用，`borrow()` 返回只读借用。如果运行到某个时刻同时存在两个可变借用（或可变与只读并存），程序 panic——规则没变，只是检查时机从编译期换到运行时，而 `Rc` 的共享结构让编译期无法静态检查。

**`RefCell` 的错误代价。** 编译期检查的错误只是编译失败，运行时检查的错误是 panic。因此 `RefCell` 只应在「编译器确实检查不了、但逻辑上你能证明不会违规」的地方使用，不要把它当成绕过借用检查器的万能通道。跨线程的对应物是 `Mutex`（阻塞等待而不是 panic），在[线程并发](./chapter-04-threads.md)一章。

## 6. 智能指针速查

| 类型 | 放宽的规则 | 线程 | 代价 |
| :-- | :-- | :-- | :-- |
| `Box<T>` | 存放位置（栈 → 堆） | 任意 | 一次堆分配 |
| `Rc<T>` | 单所有者 → 共享只读 | 单线程 | 引用计数 |
| `Arc<T>` | 单所有者 → 共享只读 | 跨线程 | 原子引用计数 |
| `RefCell<T>` | 借用检查：编译期 → 运行时 | 单线程 | 运行时检查，违规 panic |
| `Cell<T>` | 同 `RefCell`，但只支持复制型值 | 单线程 | 按值复制/移动，无运行时开销 |
| `Mutex<T>` | 单所有者 → 跨线程共享可变（需配合 `Arc`） | 跨线程 | 加锁等待 |

读完这一页，你掌握了放宽所有权规则的标准工具。下一章[trait 对象](./chapter-03-trait-objects.md)处理另一种「编译期定不下来」的情况：值的具体类型。
