---
type: reference
level: basic
---

# 标准库类型速查

本页按用途列出标准库的核心类型与常用方法，供写代码时快速查阅。读完这一页，你需要查标准库类型时，知道直接翻到哪一小节。版本基准 Rust 1.88 / Edition 2024。

## 标量与基本类型

| 类型 | 说明 | 常见操作 |
| :-- | :-- | :-- |
| `i8` ~ `i128` / `u8` ~ `u128` | 有符号 / 无符号整数 | `checked_add`、`wrapping_add`、`pow`；`abs` 仅限有符号类型 |
| `isize` / `usize` | 机器字长整数，用于索引和长度 | 同上 |
| `f32` / `f64` | IEEE 754 浮点数 | `sqrt`、`floor`、`round`、`is_nan` |
| `bool` | 布尔值 | `!` 取反，`&&`、`\|\|` |
| `char` | 4 字节 Unicode 标量值 | `is_digit`、`to_ascii_lowercase`、`is_whitespace` |
| `()` | 单元类型，无值 | 用作无返回值的函数返回类型 |
| `!` | never 类型，函数永不返回 | `panic!`、`loop {}`、`process::exit` |

## 所有权与指针

| 类型 | 说明 | 关键方法 |
| :-- | :-- | :-- |
| `Box<T>` | 堆上分配的单一所有者 | `Box::new`、解引用 `*` |
| `Rc<T>` | 单线程引用计数共享 | `Rc::new`、`Rc::clone`、`Rc::strong_count` |
| `Arc<T>` | 跨线程原子引用计数 | `Arc::new`、`Arc::clone`、`Arc::strong_count` |
| `Weak<T>` | 不增加计数的弱引用，打破循环 | `Weak::upgrade` |
| `RefCell<T>` | 运行时借用检查的可变内部 | `borrow`、`borrow_mut` |
| `Cell<T>` | `Copy` 类型的内部可变 | `get`、`set` |
| `Mutex<T>` | 跨线程互斥锁 | `lock` |
| `RwLock<T>` | 读写锁 | `read`、`write` |

## 集合

| 类型 | 说明 | 常用操作 |
| :-- | :-- | :-- |
| `Vec<T>` | 动态数组 | `push`、`pop`、`len`、`get`、`iter`、`extend` |
| `String` | 拥有所有权的 UTF-8 字符串 | `push_str`、`len`、`replace`、`split`、`to_lowercase` |
| `&str` | 字符串切片引用 | `len`、`lines`、`trim`、`contains`、`split` |
| `HashMap<K, V>` | 哈希表 | `insert`、`get`、`entry`、`remove`、`contains_key` |
| `HashSet<T>` | 哈希集合 | `insert`、`contains`、`remove` |
| `BTreeMap<K, V>` | 有序映射 | 同 `HashMap`，额外有 `range` |
| `VecDeque<T>` | 双端队列 | `push_front`、`push_back`、`pop_front` |
| `BinaryHeap<T>` | 二叉堆（最大堆） | `push`、`pop`、`peek` |

## 切片

| 类型 | 说明 | 常用操作 |
| :-- | :-- | :-- |
| `&[T]` | 元素切片 | `len`、`iter`、`first`、`last`、`windows`、`chunks`、`binary_search` |
| `&str` | 字符串切片 | 见上 |

## 错误与可空

| 类型 | 说明 | 常用操作 |
| :-- | :-- | :-- |
| `Option<T>` | `Some` 或 `None` | `unwrap`、`unwrap_or`、`map`、`and_then`、`is_some`、`?` |
| `Result<T, E>` | `Ok` 或 `Err` | `unwrap`、`expect`、`map_err`、`and_then`、`?`、`is_ok` |

## 迭代器与函数式

| 类型 / Trait | 说明 | 常用操作 |
| :-- | :-- | :-- |
| `Iterator` | 惰性产出元素的 Trait | `map`、`filter`、`fold`、`collect`、`take`、`skip`、`any`、`all`、`find`、`enumerate` |
| `Fn` / `FnMut` / `FnOnce` | 闭包的三种捕获 Trait | — |
| `impl Trait` / `dyn Trait` | 静态 / 动态分发 | — |

## 并发与异步

| 类型 | 说明 | 来源 |
| :-- | :-- | :-- |
| `thread::JoinHandle` | 线程句柄 | `std::thread` |
| `mpsc::Sender` / `Receiver` | 多生产者单消费者通道 | `std::sync::mpsc` |
| `atomic`（`AtomicU64` 等） | 原子整数 | `std::sync::atomic` |
| `Future` | 异步计算的 Trait | `std::future` |
| `Pin<Box<dyn Future>>` | 钉住的堆上 Future | `std::pin` |
| `tokio::sync::Mutex` | 异步互斥锁 | tokio |
| `tokio::sync::mpsc` | 异步通道 | tokio |

## 常用函数与宏

| 项 | 说明 |
| :-- | :-- |
| `println!` / `format!` / `dbg!` | 打印 / 格式化 / 调试打印 |
| `vec!` | 构造 `Vec` |
| `assert_eq!` / `assert!` | 断言 |
| `std::mem::drop` | 提前释放值 |
| `std::mem::take` / `replace` | 取出并替换值 |
| `std::mem::size_of` | 类型大小 |

需要某个类型的完整方法列表，运行 `rustup doc` 打开本地标准库文档查阅。读完这一页，标准库类型先翻本页定位、细节再进官方文档的路径就固定了。
