---
type: explanation
level: basic
---

# 错误处理：Result、Option 与 panic

读完这一页，你能区分可恢复错误与不可恢复错误，用 `Result`、`?` 和 `Option` 写错误处理代码，并知道何时该让程序 panic。前置知识：读过[结构体、枚举与模式匹配](./chapter-04-struct-enum-match.md)，见过 `match`。

## 1. 两类错误，两条通道

Rust 把错误分成两类，用不同的机制表达：

- **可恢复错误**：文件不存在、网络超时、输入格式不对。用 `Result<T, E>` 返回给调用方，由调用方决定怎么办。
- **不可恢复错误**：数组越界、逻辑上不可能发生的分支。用 `panic!` 终止程序。

划分的标准不是「严重程度」，而是「调用方有没有合理的处理方式」。文件不存在时调用方可能想换个路径再试，所以它是 `Result`；下标越界意味着程序逻辑本身有 bug，让程序带着错误现场崩溃比继续运行错误数据更安全。

## 2. Result 与 ? 操作符

`Result` 的定义你已经见过：`Ok(value)` 成功，`Err(error)` 失败。常见操作：打开文件可能失败，返回的是 `Result`。

```rust
use std::fs::File;
use std::io::{self, Read};

fn read_username() -> Result<String, io::Error> {
    let mut file = File::open("username.txt")?;
    let mut username = String::new();
    file.read_to_string(&mut username)?;
    Ok(username)
}

fn main() {
    match read_username() {
        Ok(name) => println!("用户名是 {name}"),
        Err(e) => println!("读取失败：{e}"),
    }
}
```

运行（目录下没有 `username.txt` 时）：

```txt
读取失败：No such file or directory (os error 2)
```

`?` 是错误处理的枢纽：它加在返回 `Result` 的调用之后，**成功时取出值继续，失败时把错误原样返回给当前函数**。上面的 `read_username` 里两个 `?` 分别在失败时把 `io::Error` 返回给调用方，而 `main` 里的 `match` 负责最终处理。

没有 `?` 的等价写法是层层 `match`，例如第一个 `?` 展开为：

```rust
let mut file = match File::open("username.txt") {
    Ok(f) => f,
    Err(e) => return Err(e),
};
```

`?` 只是这个模式的缩写。它还能转换错误类型（把 `io::Error` 转成函数声明的返回类型，只要存在 `From` 转换）。

`main` 也可以返回 `Result`，把错误交给运行时打印：

```rust
use std::fs;

fn main() -> Result<(), std::io::Error> {
    let content = fs::read_to_string("username.txt")?;
    println!("{content}");
    Ok(())
}
```

文件不存在时，这个版本由运行时按 `Debug` 格式打印错误并以退出码 1 结束；上一版由 `match` 打印「读取失败：…」的自定义提示，正常结束（退出码 0）。两种写法都常见，选哪种看你要不要自定义错误信息。

## 3. unwrap 与 expect：快速取值的出口

`unwrap` 和 `expect` 在 `Result` 或 `Option` 上直接取值：成功（或 `Some`）时返回值，失败（或 `None`）时 panic。`expect` 带一条自定义信息，出错时能更快定位：

```rust
fn main() {
    let n = "42".parse::<i32>().expect("解析数字失败");
    println!("{n}");
}
```

这三个方法适合**快速原型和确认不变量**，不适合生产路径：出错时程序直接终止，调用方失去了处理机会。经验规则是：库代码尽量返回 `Result`，把「怎么处理」留给调用方；应用代码在「这里失败就是 bug」的地方用 `expect` 表达意图。

## 4. 处理 Option

`Option` 表达「可能有值」，常见处理方式按场景选择：

```rust
fn main() {
    let maybe = Some(3u8);

    if let Some(n) = maybe {          // 只关心有值的情况
        println!("有值：{n}");
    }

    let n = maybe.unwrap_or(0);       // 无值时用默认值
    println!("{n}");

    let doubled = maybe.map(|x| x * 2); // 有值才运算，得到新的 Option
    println!("{doubled:?}");
}
```

输出：

```txt
有值：3
3
Some(6)
```

`?` 也能用于 `Option`——前提是所在函数返回 `Option`。函数返回 `Option<T>` 表示「可能得不到结果」，与返回 `Result` 表示「可能失败」分工明确。

## 5. 何时 panic，何时返回 Result

官方推荐的划分标准：

- **函数返回 `Result`**：错误是调用方能预期并处理的（文件不存在、解析失败、网络断开）。库 API 尤其应该如此。
- **直接 panic**：违反不变量、传入了文档明令禁止的参数、或到达了逻辑上不可能的分支。这类错误说明程序本身有 bug，panic 并留下调用栈比静默出错好。
- **边界处处理**：应用的最外层（如 `main`）集中处理 `Result`，把「错误转成日志、退出码或用户提示」放在一处完成。

实践中还有一个判断：**如果错误信息只对开发者有意义、调用方除了 abort 别无选择，panic 可以接受**；只要调用方可能想换个策略，就返回 `Result`。

## 6. 什么时候需要自定义错误类型

本页的示例直接用 `io::Error` 作为错误类型。一个函数可能失败的原因增多时（打开文件失败、解析失败），`Box<dyn Error>` 或 `thiserror` crate 是常见的下一步。它们属于「工程化错误处理」，本节先记住：`Result<T, E>` 的 `E` 可以是任何实现 `Error` 的类型，不必一开始就自建错误体系。原型阶段用 `Box<dyn Error>` 或 `expect`，错误类型稳定后再重构。

读完这一页，你掌握了 Rust 错误处理的主线。下一章[模块、Crate 与可见性](./chapter-08-modules.md)解决代码组织的两个问题：一个文件装不下了怎么办，以及哪些代码对外可见。
