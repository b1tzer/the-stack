---
type: howto
level: basic
---

# 读懂编译器错误：错误码与 --explain

读完这一页，你能从 Rust 的报错信息里提取关键信息，用错误码查官方解释，并掌握几个高频错误的定位思路。前置知识：写过 Rust 代码，遇到过编译错误。

## 1. 报错信息的结构

Rust 的报错信息以「详尽」著称，一条典型错误包含四部分：

```txt
error[E0382]: borrow of moved value: `s`
 --> src/main.rs:4:16
  |
2 |     let s = String::from("hello");
  |         - move occurs because `s` has type `String`, which does not implement the `Copy` trait
3 |     let t = s;
  |             - value moved here
4 |     println!("{s}");
  |                ^ value borrowed here after move
  |
  = note: this error originates in the macro `$crate::format_args_nl` which comes from the expansion of the macro `println` (in Nightly builds, run with -Z macro-backtrace for more info)
help: consider cloning the value if the performance cost is acceptable
  |
3 |     let t = s.clone();
  |              ++++++++
```

四部分分别是：

- **错误码与一句话概括**：`error[E0382]: borrow of moved value`。`E0382` 是稳定错误码，一句话说明发生了什么。
- **位置**：`--> src/main.rs:4:16` 指向出错的文件、行、列——这里是**使用**发生的位置；移动发生的位置用下方的 `-` 标注在第 3 行。
- **代码上下文**：相关代码片段，用 `^`（主位置）和 `-`（相关位置）标出关键点，并附注解（`value moved here`）。
- **帮助与建议**：`help:` 给出可直接照做的修复，`note:` 补充背景。

阅读顺序：先看一句话概括，再看 `help:` 建议，最后才回到代码上下文逐行核对。多数错误在「概括 + help」两层就已经能解决。

## 2. 用 --explain 查详细解释

每个错误码都有一篇官方详解。用 `rustc --explain` 直接查看：

```bash
rustc --explain E0382
```

输出是错误码的含义、常见成因、示例代码和修复思路。编辑器里的 rust-analyzer 通常也会在报错处提供跳转链接。这条路径值得养成习惯：错误码是稳定的，官方解释覆盖了绝大多数场景。

## 3. 高频错误码与定位思路

**E0382：borrow of moved value（移动后使用）。** 值的所有权已经移走，又尝试使用它。定位：找到「移动发生的位置」，要么在移动前用完，要么改用引用/`clone`（见[所有权与移动语义](../02-language-core/chapter-02-ownership.md)）。

**E0599：method not found（方法不存在）。** 常见于「方法在 Trait 里但没导入」，或「类型不匹配」。`E0599` 的报错通常会提示「items from traits can only be used if the trait is in scope」——补上 `use` 即可。

**E0596：cannot borrow as mutable, as it is not declared mutable（对不可变绑定取可变借用）。** 要修改的变量没有声明 `mut`。定位：给绑定加 `mut`，或把可变操作挪进能拿到 `&mut` 的地方。

其余高频错误码——E0597 生命周期、E0502 借用冲突、E0308 类型不匹配、E0277 Trait 约束不满足——按同样的思路定位：先读一句话概括和 `help:` 建议，再到[常见编译错误索引](../reference/compiler-errors.md)查对应条目的成因与修复方向，需要完整讲解时用 `rustc --explain`。

## 4. 把报错当作学习素材

Rust 的报错信息不仅指出错误，还经常**解释语言规则本身**。上面的 E0382 例子中，注解直接说明「`String` does not implement the `Copy` trait」——这就是所有权规则的提示。

读报错的正确心态：不要急着按 `help:` 建议盲改，先理解「编译器认为发生了什么」。当报错信息里出现你不认识的概念（`Copy`、`borrow`、`lifetime`），先查那个概念，再回来改代码。这样每次报错都是一次对语言规则的理解加深，而不是单纯的试错。

## 5. 报错信息太长的处理

依赖泛型、宏或异步的代码，报错信息可能拉得很长，甚至被「省略」或指向展开后的代码。处理：

- 从**最后一个** `error[` 开始看，通常最里面的错误才是根因，前面的都是连锁。
- 宏展开导致的错误，报错会同时给出展开后的位置和原始调用位置，先看原始位置。
- 把问题代码简化成最小可复现片段，往往报错就变得清晰——这也是排查复杂报错最有效的一步。

读完这一页，你能高效利用编译器的报错。需要按错误码快速查含义时，用[常见编译错误索引](../reference/compiler-errors.md)。至此工程实践系列结束：编译性能、磁盘、调试、测试、报错五块补齐了「项目变大之后」的日常技能。
