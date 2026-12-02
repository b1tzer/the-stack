---
type: tutorial
level: basic
---

# 项目一：命令行搜索工具

读完这一页，你完成了一个命令行工具：接收关键词和文件名，打印文件中包含关键词的每一行。过程中你整合了错误处理、迭代器和模块知识。前置知识：读完[02 语言核心系列](../02-language-core/chapter-01-types.md)。

## 1. 目标与准备

要做的工具叫 `rsearch`，用法：

```bash
rsearch 关键词 文件路径
```

它读取文件、逐行匹配关键词、打印命中的行。用 `cargo new` 创建：

```bash
cargo new rsearch
cd rsearch
```

## 2. 读取命令行参数

先把参数读进来。`std::env::args` 返回命令行参数迭代器，第一个是程序自身路径：

```rust
use std::env;

fn main() {
    let args: Vec<String> = env::args().collect();

    let keyword = &args[1];
    let filename = &args[2];

    println!("搜索关键词：{keyword}");
    println!("目标文件：{filename}");
}
```

`args[1]` 和 `args[2]` 是关键词与文件名。运行验证：

```bash
cargo run -- hello poem.txt
```

预期输出：

```txt
搜索关键词：hello
目标文件：poem.txt
```

`cargo run -- hello poem.txt` 中 `--` 之后的部分是传给程序本身的参数，`cargo` 不会把它当作自己的选项。

## 3. 读取文件内容

用 `fs::read_to_string` 一次性读入整个文件：

```rust
use std::env;
use std::fs;

fn main() {
    let args: Vec<String> = env::args().collect();
    let keyword = &args[1];
    let filename = &args[2];

    let content = fs::read_to_string(filename)
        .expect("读取文件失败");

    println!("{content}");
}
```

`read_to_string` 返回 `Result`，失败时 `expect` 打印信息并终止。准备一个测试文件 `poem.txt`：

```txt
I'm nobody! Who are you?
Are you nobody, too?
Then there's a pair of us - don't tell!
```

运行：

```bash
cargo run -- nobody poem.txt
```

预期输出是整个文件内容。

## 4. 匹配关键词并打印命中行

核心逻辑：逐行判断是否包含关键词：

```rust
use std::env;
use std::fs;

fn main() {
    let args: Vec<String> = env::args().collect();
    let keyword = &args[1];
    let filename = &args[2];

    let content = fs::read_to_string(filename)
        .expect("读取文件失败");

    for line in content.lines() {
        if line.contains(keyword) {
            println!("{line}");
        }
    }
}
```

`lines()` 按行切分，`contains` 判断子串。运行：

```bash
cargo run -- nobody poem.txt
```

预期输出：

```txt
I'm nobody! Who are you?
Are you nobody, too?
```

## 5. 补充参数校验与错误提示

现在的程序在参数不足或文件不存在时会 panic，错误信息不友好。补上参数校验，并把「读文件失败」改成带文件名的提示：

```rust
use std::env;
use std::fs;
use std::process;

fn main() {
    let args: Vec<String> = env::args().collect();

    if args.len() < 3 {
        eprintln!("用法：{} <关键词> <文件路径>", args[0]);
        process::exit(1);
    }

    let keyword = &args[1];
    let filename = &args[2];

    let content = match fs::read_to_string(filename) {
        Ok(text) => text,
        Err(e) => {
            eprintln!("读取 {filename} 失败：{e}");
            process::exit(1);
        }
    };

    for line in content.lines() {
        if line.contains(keyword) {
            println!("{line}");
        }
    }
}
```

测试错误路径：

```bash
cargo run -- nobody 不存在的文件.txt
```

预期输出：

```txt
读取 不存在的文件.txt 失败：No such file or directory (os error 2)
```

程序以退出码 1 结束，而不是 panic 的调用栈——这是命令行工具应有的行为。macOS/Linux 上 `cargo run` 把控制权直接交给程序，输出就是上面这些；Windows 上 cargo 还会在这行之后补一条自己的报错 `error: process didn't exit successfully: ... (exit status: 1)`，那行来自 cargo 而不是程序。

## 6. 用迭代器链替代循环

第 4 步的循环可以写成迭代器链，意图更直接：

```rust
content
    .lines()
    .filter(|line| line.contains(keyword))
    .for_each(|line| println!("{line}"));
```

两版行为一致，选哪个看个人偏好（见[闭包与迭代器](../02-language-core/chapter-09-closures-iterators.md)的讨论）。到这里，你完成了一个可用的命令行工具：它整合了参数解析、文件读取、错误处理和迭代器。

## 7. 延伸方向

这个工具还可以继续扩展，作为练习：支持忽略大小写（用 `to_lowercase` 比较）、支持从标准输入读取（`io::stdin`）、用 `clap` crate 做完整的参数解析（`--help`、可选参数）。每个扩展都对应一个你已经学过的概念。

读完这一页，你完成了第一个综合项目。下一个项目[同步 HTTP 服务](./chapter-02-http-server.md)把线程并发和网络编程串起来。
