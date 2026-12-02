---
type: explanation
level: basic
---

# 闭包与迭代器

读完这一页，你能写闭包、理解它如何捕获环境变量，并用迭代器把循环改写成链式操作。这是语言核心的最后一章。前置知识：读过[结构体、枚举与模式匹配](./chapter-04-struct-enum-match.md)、[泛型与 Trait](./chapter-05-generics-traits.md)、[集合与切片](./chapter-06-collections.md)和[引用与借用](./chapter-03-borrowing.md)。

## 1. 闭包：捕获环境的匿名函数

闭包是「可以捕获环境变量」的匿名函数。语法用两根竖线包参数，函数体紧跟：

```rust
fn main() {
    let factor = 2;
    let double = |x: i32| x * factor; // 捕获了外部的 factor

    println!("{}", double(5));
}
```

输出：

```txt
10
```

普通函数不能访问定义点之外作用域的变量，闭包可以——`double` 里用到的 `factor` 来自 `main` 的局部变量。闭包的类型由编译器推断，多数情况下连参数类型都不用写。

闭包捕获变量的方式有三种，按「需要的权限最小」自动选择：

- **只读借用**（`&`）：只读取变量，如上例。
- **可变借用**（`&mut`）：闭包内修改变量，闭包存活期间变量不能被其他地方使用。
- **取得所有权**（`move`）：加 `move` 关键字强制转移，常用于把数据交给另一个线程（后续的并发主题会反复用到）。

```rust
fn main() {
    let mut count = 0;
    let mut inc = || {
        count += 1;   // 闭包需要修改 count，捕获为可变借用
        println!("count = {count}");
    };

    inc();
    inc();
}
```

输出：

```txt
count = 1
count = 2
```

闭包对应的三种 Trait 是 `Fn`（只读捕获）、`FnMut`（可变捕获）、`FnOnce`（拿走所有权）。本阶段不需要背它们：编译器会推断，报错时错误信息会告诉你闭包被当成了哪种。

## 2. 迭代器：统一处理序列

迭代器是「可以依次产出元素的类型」。`Vec` 等集合提供三种迭代方法：

| 方法 | 产出 | 集合在此之后 |
| :-- | :-- | :-- |
| `iter()` | `&T` | 仍可用 |
| `iter_mut()` | `&mut T` | 仍可用 |
| `into_iter()` | `T`（所有权） | 被消费 |

最常用的是 `iter()`：

```rust
fn main() {
    let nums = vec![1, 2, 3];

    for n in nums.iter() {
        println!("{n}");
    }

    println!("{nums:?}"); // nums 仍有效
}
```

输出：

```txt
1
2
3
[1, 2, 3]
```

`for` 循环底层就是反复调用迭代器的 `next` 方法。你可以自己调用它，观察产出的顺序：

```rust
fn main() {
    let mut iter = [1, 2, 3].iter();
    println!("{:?}", iter.next()); // Some(1)
    println!("{:?}", iter.next()); // Some(2)
    println!("{:?}", iter.next()); // Some(3)
    println!("{:?}", iter.next()); // None
}
```

输出：

```txt
Some(1)
Some(2)
Some(3)
None
```

迭代器是**惰性**的：不调用消费方法（`next`、`for`、`collect` 等），适配器链不会执行任何计算。

## 3. 适配器：map、filter 与 collect

适配器接收迭代器、返回新迭代器，可以链式组合：

```rust
fn main() {
    let nums = vec![1, 2, 3, 4, 5, 6];

    let even_squares: Vec<i32> = nums
        .iter()
        .filter(|&&n| n % 2 == 0)  // 保留偶数
        .map(|&n| n * n)           // 平方
        .collect();                // 收集成 Vec

    println!("{even_squares:?}");
}
```

输出：

```txt
[4, 16, 36]
```

逐段看：

- `filter` 保留谓词为真的元素。`nums.iter()` 产出的是 `&i32`，闭包收到 `&&n`，`&&n` 解引用两次得到值，判断奇偶。
- `map` 对每个元素变换。`nums.iter()` 产出 `&i32`，闭包用模式 `&n` 把它解构为 `i32`，`n * n` 在 `i32` 上计算。
- `collect` 把迭代器收进集合。目标类型由变量标注 `Vec<i32>` 决定。

`collect` 还能收成 `HashMap`、`String` 等任何实现了 `FromIterator` 的类型，靠类型标注决定产物。其他常用适配器：`take`（取前 n 个）、`skip`（跳过前 n 个）、`fold`（累积）、`sum`、`any`、`all`、`find`。

## 4. 迭代器与循环：表达力与性能

链式写法胜在**意图直接**：`filter`、`map`、`collect` 各自表达一步，数据流从左到右。等价的循环需要临时变量和嵌套判断，读者要在心里模拟执行才能还原意图。

性能上不必担心：迭代器与手写循环编译后通常生成同样高效的代码，这是「零成本抽象」的典型场景。选择标准是表达力——用循环更清楚的地方（需要提前退出、有副作用）继续用循环；纯数据变换用迭代器链。

一个容易踩的点：`iter()` 与 `into_iter()` 混用。想在链式变换后还使用原集合，就 `iter()`（或 `iter().cloned()` 得到拥有所有权的流）；变换完原集合不再需要，`into_iter()` 免去一层引用。

读完这一页，语言核心的九章全部结束。你已经有能力读懂并书写常规的 Rust 代码。接下来两个方向供选择：按学习地图回顾所有权与借用两章巩固根基，或者继续进入[类型与所有权深入](../03-types-ownership-deep/chapter-01-lifetimes.md)系列——生命周期、智能指针、线程并发在那里展开。
