---
type: tutorial
level: basic
---

# 第一个项目：命令行猜数字

读完这一页，你完成了一个可运行的猜数字游戏：它读入键盘输入、生成随机数、比较大小并循环，直到猜对。过程中你第一次接触变量、方法调用、`match` 和 `loop`，但不必现在就完全理解它们——后续章节会逐一展开。前置知识：按[安装与配置](./chapter-03-installation.md)装好了工具链，会用终端执行命令。

## 1. 创建项目

执行：

```bash
cargo new guessing-game
cd guessing-game
```

`src/main.rs` 里是一个输出 `Hello, world!` 的最小程序。先运行一次，确认一切正常：

```bash
cargo run
```

预期输出：

```txt
Hello, world!
```

本页接下来的每一步都可以用 `cargo run` 运行验证，每步之后程序都是完整可运行的。

## 2. 读取用户输入

把 `src/main.rs` 替换为下面的内容：

```rust
use std::io;

fn main() {
    println!("猜一个 1 到 100 之间的数字！");

    let mut guess = String::new();

    io::stdin()
        .read_line(&mut guess)
        .expect("读取输入失败");

    println!("你猜的是：{guess}");
}
```

运行后程序会等待输入。输入 `50` 并回车：

```txt
猜一个 1 到 100 之间的数字！
50
你猜的是：50
```

逐行看这段代码：

- `let mut guess = String::new();` 声明一个变量 `guess`，类型是 `String`。`mut` 表示它可变，后面要往里写入内容。
- `io::stdin()` 返回标准输入句柄，`.read_line(&mut guess)` 把一行输入追加进 `guess`。`&mut` 表示把 `guess` 以可变引用传入——`read_line` 需要修改它的内容。
- `read_line` 返回一个 `Result` 值，表示操作可能失败。`.expect("读取输入失败")` 的意思是：如果失败，就打印括号里的信息并退出程序。

`use std::io;` 引入标准库的输入输出模块，让 `io::stdin()` 这个写法成立。注意 `println!` 结尾的感叹号——那是宏调用的语法；`String::new()`、`read_line` 这类普通函数调用不带感叹号。宏的机制在后续系列展开，本阶段只记住这个区别。

## 3. 生成随机数

随机数由社区 crate **rand** 提供。Rust 标准库不内置随机数生成器，这类通用功能由生态提供，通过 `cargo add` 引入：

```bash
cargo add rand
```

这个命令把依赖写入 `Cargo.toml`，下次构建时会自动下载。打开 `Cargo.toml` 可以看到依赖一节：

```toml
[dependencies]
rand = "0.10.4"
```

版本号以你执行时的最新版本为准。把 `main.rs` 的完整内容改为（相比上一步只多了生成随机数的一行）：

```rust
use std::io;

fn main() {
    println!("猜一个 1 到 100 之间的数字！");

    let secret_number = rand::random_range(1..=100);

    let mut guess = String::new();

    io::stdin()
        .read_line(&mut guess)
        .expect("读取输入失败");

    println!("你猜的是：{guess}");
}
```

`rand::random_range(1..=100)` 生成一个 1 到 100 之间（含两端）的随机整数。`1..=100` 是范围表达式：`..` 表示不含右端点（`1..100` 是 1 到 99），`..=` 表示包含右端点，所以这里用 `..=`。

这里没有写 `use rand::...`，直接用 `rand::random_range(...)` 完整路径调用。`use` 的作用只是给路径起短名字，不是「引入功能」——`std::io::stdin()` 不写 `use std::io;` 时同样可以用完整路径调用。写完整路径（如 `rand::random_range`）还是先用 `use` 再写短名（如 `io::stdin`），只是书写风格的选择。

运行 `cargo run`，程序行为暂时没有可见变化——随机数被算出来但没有用上（编译时会有 `unused variable: secret_number` 警告，下一节就会用到它）。

## 4. 比较大小

把输入从字符串转换成数字，再与随机数比较。`main.rs` 完整内容：

```rust
use std::cmp::Ordering;
use std::io;

fn main() {
    println!("猜一个 1 到 100 之间的数字！");

    let secret_number = rand::random_range(1..=100);

    println!("请输入你的猜测：");

    let mut guess = String::new();

    io::stdin()
        .read_line(&mut guess)
        .expect("读取输入失败");

    let guess: u32 = guess.trim().parse().expect("请输入一个数字！");

    println!("你猜的是：{guess}");

    match guess.cmp(&secret_number) {
        Ordering::Less => println!("太小了！"),
        Ordering::Greater => println!("太大了！"),
        Ordering::Equal => println!("猜对了！"),
    }
}
```

新增的三处：

- `use std::cmp::Ordering;` 引入后面用到的类型。
- `let guess: u32 = guess.trim().parse().expect(...)` 重新声明了一个叫 `guess` 的新变量，类型标注为 `u32`（32 位无符号整数）。`trim()` 去掉输入末尾的换行符，`parse()` 尝试把字符串解析成数字。这是 Rust 的**变量遮蔽**（shadowing）：新变量盖住旧的同名变量，旧的 `String` 之后不再使用。
- `guess.cmp(&secret_number)` 比较两个数，返回 `Ordering` 枚举的三个可能值之一；`match` 按值分支处理，覆盖所有三种情况。

输入 `50` 运行：

```txt
猜一个 1 到 100 之间的数字！
请输入你的猜测：
50
你猜的是：50
太大了！
```

再运行几次，`cargo run` 会生成新的随机数，输出随你的输入变化。

## 5. 处理非法输入并循环

现在程序只运行一轮，而且输入非数字会直接退出。用 `loop` 把「读入—比较」包起来，把非数字输入变成重新询问，猜对了就退出。完整程序如下：

```rust
use std::cmp::Ordering;
use std::io;

fn main() {
    println!("猜一个 1 到 100 之间的数字！");

    let secret_number = rand::random_range(1..=100);

    loop {
        println!("请输入你的猜测：");

        let mut guess = String::new();

        io::stdin()
            .read_line(&mut guess)
            .expect("读取输入失败");

        let guess: u32 = match guess.trim().parse() {
            Ok(num) => num,
            Err(_) => {
                println!("请输入一个数字！");
                continue;
            }
        };

        println!("你猜的是：{guess}");

        match guess.cmp(&secret_number) {
            Ordering::Less => println!("太小了！"),
            Ordering::Greater => println!("太大了！"),
            Ordering::Equal => {
                println!("猜对了！");
                break;
            }
        }
    }
}
```

与上一步的差异：

- `loop { ... }` 表示无限循环，只有执行到 `break` 才退出。
- 解析输入不再用 `expect`，改用 `match`：`Ok(num)` 表示解析成功，取到数字；`Err(_)` 表示失败，打印提示后 `continue` 直接开始下一轮循环。这样输入 `abc` 不会让程序退出。
- 猜对的分支多了一个 `break`，退出循环；解析失败的分支用 `continue` 跳过本次循环、直接进入下一轮。

运行并依次输入 `abc`、`50`、`25`（随机数不同，输出会有差异）：

```txt
猜一个 1 到 100 之间的数字！
请输入你的猜测：
abc
请输入一个数字！
请输入你的猜测：
50
你猜的是：50
太大了！
请输入你的猜测：
25
你猜的是：25
猜对了！
```

程序猜对即退出。至此你完成了第一个 Rust 项目。

## 6. 这个项目里发生了什么

回头看一遍，这个不到 40 行的程序里已经出现了 Rust 最重要的几个元素：

- **变量**：`let` 声明，默认不可变，可变需要 `mut`。详细规则在[类型与变量](../02-language-core/chapter-01-types.md)。
- **Result 与 match**：`read_line` 和 `parse` 都可能失败，返回值是 `Result`，必须显式处理成功与失败两种情况。这是 Rust 错误处理的入口，在[错误处理](../02-language-core/chapter-07-error-handling.md)展开。
- **方法与借用**：`.read_line(&mut guess)` 通过可变引用修改调用者传入的值。借用的完整规则在[引用与借用](../02-language-core/chapter-03-borrowing.md)。
- **枚举**：`Ordering` 和 `Result` 都是枚举，`match` 按变体分支。结构在[结构体、枚举与模式匹配](../02-language-core/chapter-04-struct-enum-match.md)展开。

读完这一页，你可以开始系统学习语言核心。下一章[类型与变量](../02-language-core/chapter-01-types.md)解释 `let`、类型推断和整数类型的细节，你刚才见过的每一条语法都会在那里得到定义。
