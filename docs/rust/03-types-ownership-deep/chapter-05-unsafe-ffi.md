---
type: explanation
level: advanced
---

# unsafe 与 FFI：安全 Rust 的边界

读完这一页，你能理解 `unsafe` 块的五个用途、知道它的责任边界，并用 FFI 调用外部 C 函数。前置知识：读过[线程并发](./chapter-04-threads.md)，理解所有权与借用规则。

## 1. unsafe 是什么、不是什么

Rust 的安全保证（无悬垂指针、无数据竞争）由编译期检查提供，但有些操作编译器无法验证：访问裸指针、调用其他语言写的函数。这类操作被划进 **unsafe** 的范畴——写这些代码时，编译器不再替你把关，正确性由你自己负责。

两个常见的误解先说清：

- **unsafe 不是绕过一切检查**。`unsafe` 块里大部分规则仍然生效：借用检查、类型检查照常。`unsafe` 只是放开了五类特定操作。
- **unsafe 不等于快**。unsafe 代码优化空间更大，但不会因为标了 unsafe 就变快。

unsafe 解锁的五类操作：解引用裸指针、调用 unsafe 函数、访问可变 `static`、实现 unsafe Trait、读取 `union` 字段。前两类是 FFI 的基础。

## 2. 裸指针

裸指针（`*const T`、`*mut T`）与引用不同：不遵守借用规则、可以为空、编译器不保证其指向有效内存。创建裸指针是安全的，**解引用**才必须放在 `unsafe` 块里：

```rust
fn main() {
    let mut value = 42;
    let ptr: *mut i32 = &mut value;   // 从引用创建裸指针：安全

    unsafe {
        *ptr += 1;                    // 解引用：unsafe
        println!("{value}，指针指向 {}", *ptr);
    }
}
```

输出：

```txt
43，指针指向 43
```

裸指针的主要用途是跨越安全边界：与 C 代码交互时，C 侧只给你指针。安全 Rust 代码内部几乎不需要裸指针。

## 3. FFI：调用 C 函数

FFI（Foreign Function Interface）让 Rust 与其他语言互操作。调用外部函数时，用 `unsafe extern "C"` 声明函数的签名，告诉编译器按 C 的 ABI 调用：

```rust
// 声明 C 标准库里的函数 abs
unsafe extern "C" {
    fn abs(input: i32) -> i32;
}

fn main() {
    let x = -42;
    let result = unsafe { abs(x) };   // 调用外部函数：unsafe
    println!("{x} 的绝对值是 {result}");
}
```

输出：

```txt
-42 的绝对值是 42
```

这个示例可以在常规原生平台运行，因为 `abs` 来自 C 标准库，链接器默认可用（wasm 等没有 C 标准库的目标除外）。要点：

- **`unsafe extern "C"` 块**声明「这些函数存在于外部」，编译器不检查实现，只按签名生成调用。Edition 2024 起 `extern` 块必须带 `unsafe` 前缀——声明外部函数本身就是一种安全承诺，编译器要求你显式承认它。
- 调用外部函数是 unsafe：编译器无法验证 C 侧是否兑现了签名承诺（参数类型、返回值、安全性）。C 函数可能写入非法内存、返回悬垂指针，这些责任都落在声明和调用者身上。
- `"C"` 是 ABI 名称，另常见 `"system"`（在 32 位 x86 Windows 上等价 `"stdcall"`）。大多数库用 C ABI。

实际项目里，复杂的 C 接口通常由工具生成绑定（bindgen 从 C 头文件生成 Rust 声明），或直接用社区已维护好的绑定 crate（如 `libc` 提供 C 标准库声明）。手写 `extern "C"` 适用于函数数量少的场景。

## 4. 反向：把 Rust 函数导出给 C

方向反过来时，把 Rust 函数标成 `extern "C"` 并禁止名称改写（`#[unsafe(no_mangle)]`），就能从 C 侧调用：

```rust
#[unsafe(no_mangle)]
pub extern "C" fn add_numbers(a: i32, b: i32) -> i32 {
    a + b
}

fn main() {
    // 本程序内部直接调用也合法，不涉及跨语言链接与符号解析
    println!("{}", add_numbers(2, 3));
}
```

输出：

```txt
5
```

被导出的函数有几个硬约束：签名只能用 C 兼容的类型（裸指针、基础整数、`extern "C"` 结构）；Rust 特有的类型（`String`、`Vec`、`&str`、trait 对象）不能按值跨界，而 `&T`/`&mut T` 本身按指针表示，可以出现在签名里。跨语言边界的数据转换需要显式胶水代码。

## 5. unsafe 的正确使用姿势

unsafe 代码的负担不在语法，在**不变量**：安全 Rust 依赖的保证（引用不为空、借用不重叠、`Send` 类型真能跨线程）在 unsafe 边界处全部由你负责。实践中的纪律：

- **把 unsafe 封装进安全接口**。让 unsafe 块尽量小，外面包一层签名安全、内部逻辑可验证的函数，比如 `fn get_value(ptr: *const i32) -> Option<i32>` 检查空指针后返回 `Option`。调用方永远只看到安全 API。
- **用注释写明为什么安全**。每个 unsafe 块都回答：这里违反了哪条安全假设，为什么调用方式下它依然成立。
- **出错时优先怀疑 unsafe 边界**。难以复现的崩溃、只在特定优化级别出现的问题，多半出在 unsafe 代码上。审查时把 unsafe 块当作重点区域。

安全代码能覆盖绝大多数需求。作者的体会是：unsafe 代码不难写，难的是长期验证它始终正确——所以正确的策略是让它出现得越少越好。

读完这一页，你了解了安全边界的规则。unsafe 与 FFI 的深入话题（`MaybeUninit`、内存布局、unsafe Trait 实现）在需要时再查官方文档。下一章[宏](./chapter-06-macros.md)回到纯安全 Rust，讲代码生成。
