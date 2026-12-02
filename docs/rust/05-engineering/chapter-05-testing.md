---
type: howto
level: basic
---

# 测试工作流：单元、集成与文档测试

读完这一页，你能写单元测试、集成测试和文档测试，并知道每种测试放在哪里、怎么运行。前置知识：读过[错误处理](../02-language-core/chapter-07-error-handling.md)，会写基本函数。

## 1. 单元测试：写在模块内部

单元测试与被测代码放在同一个文件，用 `#[cfg(test)]` 标记测试模块、`#[test]` 标记测试函数：

```rust
pub fn add(a: i32, b: i32) -> i32 {
    a + b
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_add() {
        assert_eq!(add(2, 3), 5);
    }

    #[test]
    fn test_add_negative() {
        assert_eq!(add(-1, 1), 0);
    }
}
```

`#[cfg(test)]` 让测试模块只在 `cargo test` 时编译，不进入正常构建。`use super::*` 引入父模块的内容。

断言宏：`assert_eq!`（相等）、`assert!`（真值）、`assert_ne!`（不等）。失败时 `assert_eq!` 会打印两个值，便于定位。对于「应当 panic」的情况用 `#[should_panic]`：

```rust
#[test]
#[should_panic]
fn test_panics() {
    panic!("这个测试期望 panic");
}
```

## 2. 运行测试

```bash
cargo test
```

预期输出（末尾）：

```txt
test result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

常用选项：

- `cargo test test_add`：只运行名字包含 `test_add` 的测试。
- `cargo test -- --nocapture`：显示测试内的 `println!` 输出（默认被捕获）。
- `cargo test -- --ignored`：运行被 `#[ignore]` 标记的测试。

测试失败时输出会指出是哪个断言、期望值与实际值各是什么，直接定位到行。

## 3. 集成测试：放在 tests/ 目录

集成测试测试「外部行为」——通过 crate 的公开 API 调用，不接触内部实现。放在项目根目录的 `tests/` 目录，每个文件是独立的 crate：

`tests/integration_test.rs`：

```rust
use myapp::add;

#[test]
fn test_add_from_outside() {
    assert_eq!(add(10, 20), 30);
}
```

前提是 `add` 在 `src/lib.rs` 里声明为 `pub`。集成测试只能调用公开 API，这反过来迫使你把逻辑放进 `lib.rs` 并暴露合理的公开接口——这也是「逻辑放 lib、main 只做启动」组织方式的红利（见[模块、Crate 与可见性](../02-language-core/chapter-08-modules.md)）。

`cargo test` 会同时运行单元测试和 `tests/` 下的集成测试，输出分两段统计。

## 4. 文档测试：示例代码即测试

doc comment 里的代码块会被当作测试运行，保证文档示例不会过时：

```rust
/// 计算两个数的和。
///
/// ```
/// let result = myapp::add(2, 3);
/// assert_eq!(result, 5);
/// ```
pub fn add(a: i32, b: i32) -> i32 {
    a + b
}
```

`cargo test` 会编译并运行 `///` 注释里的代码块。这对库作者价值巨大：API 文档里的示例永远是「真的能跑」的。文档测试失败时，错误信息指向对应文档行。

## 5. 测试的组织习惯

- **测试行为，不测试实现**。重构内部代码不应该让测试大量失效；断言应该针对可观察的结果。
- **单元测边界，集成测流程**。分支逻辑用单元测试覆盖，跨模块的完整流程用集成测试。
- **让测试可读**。测试函数名描述场景（`test_add_negative` 比 `test1` 有意义），失败时名字就是线索。
- **失败要能复现**。避免依赖随机数、网络、时间的测试；确需依赖时用可注入的替代。

读完这一页，你能建立完整的测试工作流。测试没通过时，读懂编译器的错误信息是排障的关键——下一章[读懂编译器错误](./chapter-06-compiler-errors.md)讲如何利用 Rust 的报错信息本身来学习与定位。
