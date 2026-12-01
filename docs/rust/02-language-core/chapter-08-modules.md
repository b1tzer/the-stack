---
type: explanation
level: basic
---

# 模块、Crate 与可见性

读完这一页，你能把代码拆进多个文件、用 `use` 缩短路径，并用 `pub` 精确控制哪些代码对外可见。前置知识：读过[泛型与 Trait](./chapter-05-generics-traits.md)，写过单个 `main.rs` 的项目。

## 1. 包与 crate

先理清两个词：

- **包（package）**：`cargo new` 创建的整个项目，有一个 `Cargo.toml`。包可以包含多个 crate。
- **crate**：编译单元，是模块树的根。二进制 crate 有 `main` 函数，编译成可执行文件；库 crate 没有 `main`，编译成可被其他项目引用的库。

`cargo new` 默认生成的是二进制包：`src/main.rs` 是 crate 根。`src/lib.rs` 存在时，同一包还会生成一个库 crate，项目内和项目外都能引用它。习惯做法是：**把逻辑放 `lib.rs`，让 `main.rs` 只负责启动**——这样逻辑可以被测试和复用。

## 2. 模块与文件组织

模块用 `mod` 声明，作用是划分作用域和可见性。同一文件内的模块：

```rust
mod front_of_house {
    pub mod hosting {
        pub fn add_to_waitlist() {
            println!("加入候位名单");
        }
    }
}

fn main() {
    front_of_house::hosting::add_to_waitlist();
}
```

输出：

```txt
加入候位名单
```

代码变多后，模块搬到单独文件。规则只有一条：`mod 模块名;` 声明模块，内容放在**同名文件**（或同名目录下的 `mod.rs`）。例如把上面例子拆开：

`src/main.rs`：

```rust
mod front_of_house;

fn main() {
    front_of_house::hosting::add_to_waitlist();
}
```

`src/front_of_house.rs`：

```rust
pub mod hosting;
```

`src/front_of_house/hosting.rs`：

```rust
pub fn add_to_waitlist() {
    println!("加入候位名单");
}
```

目录结构：

```txt
src/
├── main.rs
├── front_of_house.rs
└── front_of_house/
    └── hosting.rs
```

子模块的两种风格等价：`front_of_house/hosting.rs`（现代风格，推荐）和 `front_of_house/hosting/mod.rs`（旧风格）。一个模块要对外可见，沿途每一层都需要 `pub`：`main.rs` 里的 `mod front_of_house;` 是私有的没关系，因为同 crate 内可见，但 `front_of_house.rs` 里的 `pub mod hosting;` 和 `hosting.rs` 里的 `pub fn` 缺一不可，否则 `main` 无法调用。

## 3. 路径与 use

模块树中的位置用路径表达。绝对路径以 `crate` 开头，相对路径以 `self`、`super` 或当前模块名开头：

```rust
crate::front_of_house::hosting::add_to_waitlist(); // 绝对路径
front_of_house::hosting::add_to_waitlist();        // 相对路径
```

路径太长时用 `use` 引入：

```rust
use crate::front_of_house::hosting;

fn main() {
    hosting::add_to_waitlist();
}
```

`use` 只是创建短名称，不改变可见性。惯例：函数 `use` 到模块一级（`hosting::add_to_waitlist()`，保留归属信息），类型 `use` 到类型本身（`HashMap` 直接用）。`as` 可以改名，避免与现有名称冲突。

## 4. 可见性：pub 的含义

`pub` 是「对外可见」的开关，粒度可以精确控制：

| 写法 | 可见范围 |
| :-- | :-- |
| `pub` | 包外可见（公开 API） |
| `pub(crate)` | 整个包内可见，包外不可见 |
| `pub(super)` | 仅父模块可见 |
| 不写 | 仅当前模块及其子模块可见 |

`pub(crate)` 是设计库 API 时的常用工具：内部共享、对外隐藏。

一个反直觉的规则值得单独记住：**结构体字段的可见性逐个声明**。`pub struct` 的私有字段包外不可读写；想让哪个字段可访问，就给哪个字段单独写 `pub`。而枚举的变体跟随枚举本身的可见性，不能逐个控制。

```rust
pub struct User {
    pub username: String,  // 公开
    password_hash: String, // 私有
}
```

## 5. 依赖：cargo add

外部 crate 通过 `cargo add` 引入（第一个项目里用过 `cargo add rand`）。它会写入 `Cargo.toml` 的 `[dependencies]` 一节并解析兼容版本：

```toml
[dependencies]
rand = "0.10.4"
```

版本号前的 `^` 语义：允许自动升级到 0.10.x 系列的最新版，不跨 0.11。`cargo build` 时按版本约束解析依赖并下载，锁定的具体版本记录在 `Cargo.lock` 里——这个文件应提交进版本库，保证团队构建一致。

引入的 crate 名可以直接在代码里使用（`rand::random_range(...)`），它由依赖声明进入模块树，不需要写 `mod`。

## 6. 组织原则

拆模块时按「谁和谁一起变」划分，而不是按文件行数：

- 一个模块解决一个职责：网络层、存储层、解析器各成模块，而不是 `utils.rs` 装一切。
- 公开 API 尽量窄：先 `pub(crate)`，确定要给别人用时再放开 `pub`。收紧可见性是破坏性变更，放开则不是。
- 深层路径不值得心疼：`use` 解决长度，深度本身帮助导航。

读完这一页，你的项目可以按模块组织了。下一章[闭包与迭代器](./chapter-09-closures-iterators.md)是语言核心的最后一章，介绍函数式编程的两个构件。
