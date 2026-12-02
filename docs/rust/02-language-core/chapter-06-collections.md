---
type: explanation
level: basic
---

# 集合与切片

读完这一页，你能用 `Vec` 存可变长度的序列、理清 `String` 与 `&str` 的分工、用 `HashMap` 做键值存储，并理解切片如何借用集合的一部分。前置知识：读过[所有权与移动语义](./chapter-02-ownership.md)和[引用与借用](./chapter-03-borrowing.md)。

## 1. Vec：可变长度的序列

`Vec<T>`（vector，常读作「vec」）在堆上存放同类型的值序列，长度可变。构造、添加和读取：

```rust
fn main() {
    let mut nums: Vec<i32> = Vec::new(); // 空 vec，元素类型从标注推断
    nums.push(1);
    nums.push(2);
    nums.push(3);

    println!("长度 {}，第一个元素 {}", nums.len(), nums[0]);

    for n in &nums {   // 只读借用遍历
        println!("{n}");
    }
}
```

输出：

```txt
长度 3，第一个元素 1
1
2
3
```

`vec!` 宏从字面量直接构造：

```rust
let nums = vec![1, 2, 3];
```

两种读取方式的行为差异很重要：

```rust
fn main() {
    let nums = vec![1, 2, 3];

    let first = &nums[0];            // 下标访问：越界直接 panic
    let second = nums.get(1);        // get：返回 Option<&i32>，越界得 None

    println!("{first} {:?}", second);
}
```

输出：

```txt
1 Some(2)
```

下标越界会 panic（程序终止），`get` 返回 `Option` 让你自己决定怎么处理。选择依据是「越界是否属于程序的 bug」：属于，就让它 panic 暴露；可能来自外部输入，就用 `get` 走正常处理路径。

对 `Vec` 的修改要遵守借用规则：一边 `for` 遍历一边 `push` 会编译失败——遍历持有只读借用，`push` 需要可变借用，两者冲突。正确做法是先收集要追加的内容，再一次性 `extend`。

## 2. String 与 &str

这是 Rust 新手最容易混淆的一对类型，先记住分工：

- **`String`**：**拥有**文本的字符串，内容可变、可增长，存放在堆上。
- **`&str`**：对一段 UTF-8 文本的**只读引用**，不拥有数据。字面量 `"hello"` 是 `&str`，指向编译期嵌入程序的静态数据。

两者的转换方向单一：`&str` 可以从 `String` 借来，`String` 从 `&str` 构造：

```rust
fn main() {
    let mut s = String::from("hello");  // &str 构造 String
    s.push_str(", world");              // String 可变

    let slice: &str = &s;               // String 借出 &str
    println!("{slice}");
    println!("{}", s.len());            // 12 字节
}
```

输出：

```txt
hello, world
12
```

函数参数应该用哪个？**只读用 `&str`，要修改或持有用 `String`**。`&str` 更通用——`String` 能自动转成 `&str`，反过来不行。

一个容易误解的细节：`s.len()` 返回的是**字节数**，不是字符数。`"你好".len()` 是 6（两个汉字各占 3 字节）。按字符遍历用 `chars()`，按字节切分时要当心把多字节字符切开。

## 3. HashMap：键值存储

`HashMap<K, V>` 按键存值，键需可哈希。构造与插入：

```rust
use std::collections::HashMap;

fn main() {
    let mut scores = HashMap::new();
    scores.insert("blue", 10);
    scores.insert("yellow", 50);

    println!("{:?}", scores.get("blue"));     // Some(10)
    println!("{:?}", scores.get("green"));    // None

    for (team, score) in &scores {
        println!("{team}: {score}");
    }
}
```

输出：

```txt
Some(10)
None
blue: 10
yellow: 50
```

`HashMap` 的迭代顺序因哈希种子而异，你运行时这两行的顺序可能与示例不同。

覆盖与按需插入是两种高频操作：

```rust
scores.insert("blue", 25);                    // 覆盖：blue 变成 25

scores.entry("blue").or_insert(30);           // 不存在才插入
scores.entry("green").or_insert(30);          // green 不存在，插入 30
```

`entry` 返回键的位置，`or_insert` 只在键不存在时写入。这个 API 把「查一次、插一次」合并成一次哈希查找，也避免了先 `get` 再 `insert` 的借用冲突。

注意 `insert` 会把值的所有权移进 map。想留着原值继续用，插入 `clone` 或插入引用。

## 4. 切片：借用集合的一部分

切片（slice）是对集合中**一段连续元素**的只读视图，类型写作 `&[T]`（字符串切片是 `&str`，其中 `str` 是独立的 UTF-8 字符串类型，与字节数组不是同一类型，只能经 `as_bytes` / `from_utf8` 互转）：

```rust
fn main() {
    let nums = vec![1, 2, 3, 4, 5];
    let middle = &nums[1..4];        // 元素 2、3、4

    println!("{:?}", middle);
    println!("和：{}", sum(middle)); // 传给只读函数，不交出所有权
}

fn sum(nums: &[i32]) -> i32 {
    nums.iter().sum()
}
```

输出：

```txt
[2, 3, 4]
和：9
```

切片不拥有数据，它只是「起始位置 + 长度」的引用，指向 `Vec` 的内部缓冲区。因此切片受借用规则约束：`middle` 活跃期间，不能修改 `nums`。

函数参数用 `&[T]` 而不是 `&Vec<T>` 是好习惯：`Vec` 能转成切片，数组也能转成切片，函数适用面更广。

## 5. 三个类型的分工小结

| 需求 | 类型 |
| :-- | :-- |
| 拥有可变长度序列，可增长 | `Vec<T>` |
| 拥有可变文本 | `String` |
| 只读地借用一段序列 | `&[T]` |
| 只读地借用一段文本（含字符串字面量） | `&str` |
| 按任意键存取 | `HashMap<K, V>` |

读完这一页，你掌握了标准库的主要集合类型。程序总会遇到「这里可能没有值」「那里可能失败」——Rust 把它们都表达成类型，下一章[错误处理](./chapter-07-error-handling.md)讲怎么处理 `Option` 和 `Result`。
