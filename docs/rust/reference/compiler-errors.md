---
type: reference
level: basic
---

# 常见编译错误索引

本页按错误码列出高频编译错误的一句话含义、典型成因与修复方向，供排查报错时快速查阅。读完这一页，拿到 `E0xxx` 就能先查到定位方向；详细解释用 `rustc --explain EXXXX` 查看。

## 所有权与借用

| 错误码 | 含义 | 成因与修复 |
| :-- | :-- | :-- |
| E0382 | borrow of moved value | 值被移动后又被使用。移动前用完，或改引用、`clone` |
| E0502 | cannot borrow as mutable while borrowed as immutable | 只读借用期间又可变借用。缩小借用作用域 |
| E0507 | cannot move out of borrowed content | 从引用里移动值。改用引用、`clone` 或 `take` |
| E0515 | cannot return reference to local variable | 返回了指向局部变量的引用。返回拥有所有权的值 |
| E0597 | borrowed value does not live long enough | 借用的值活得不够久。调整作用域或所有权 |
| E0596 | cannot borrow as mutable, as it is not declared mutable | 对不可变绑定取可变借用。加 `mut` |

## 生命周期

| 错误码 | 含义 | 成因与修复 |
| :-- | :-- | :-- |
| E0106 | missing lifetime specifier | 函数返回引用但无法推断生命周期。显式标注 |
| E0495 | cannot infer an appropriate lifetime | 编译器已不再发出此码，仅历史代码可见 |
| E0496 | lifetime name shadows a lifetime already in scope | 生命周期名重复。换名 |

「lifetime may not live long enough」这类生命周期诊断**没有错误码**，直接读报错正文即可。

## 类型系统

| 错误码 | 含义 | 成因与修复 |
| :-- | :-- | :-- |
| E0308 | mismatched types | 类型不匹配。看期望类型，改声明或转换 |
| E0277 | trait bound not satisfied | 类型未实现所需 Trait。补实现或改约束 |
| E0369 | binary operation cannot be applied to type | 对不支持的类型做运算。转换或实现 Trait |
| E0107 | wrong number of type arguments | 类型参数数量不对。核对泛型定义 |
| E0599 | method not found | 方法不存在，常见于 Trait 未导入。补 `use` |

## 集合与字符串

| 错误码 | 含义 | 成因与修复 |
| :-- | :-- | :-- |
| E0609 | no field on type | 访问了不存在的字段。核对字段名或类型 |
| E0277 | the size for values of type cannot be known | 类型大小不可知（常见于 trait 对象）。用 `&dyn` 或 `Box<dyn>` |
| E0716 | temporary value dropped while borrowed | 临时值在借用结束前被释放（如 `&s.trim()`）。先绑定给变量再借用 |

同一个错误码可以对应不同的诊断：E0277 既可表示上文「类型系统」一节的 Trait 未实现，也可表示上表的类型大小不可知——以报错正文的一句话概括为准。

## 宏与属性

| 错误码 | 含义 | 成因与修复 |
| :-- | :-- | :-- |
| E0308 | mismatched types（出现在宏展开中） | 类型不匹配，但位置指向宏展开后的代码。按报错中的 `in this macro invocation` 回到宏调用点，核对传入的值 |

## 使用方式

1. 先看报错的一句话概括和 `help:` 建议。
2. 记下错误码，运行 `rustc --explain <错误码>` 看官方详解与示例。
3. 复杂报错从最后一个 `error[` 开始读，先解决根因。
4. 报错信息里出现不认识的术语（`Copy`、`borrow`、`lifetime`）时，回到正文对应章节理解该概念。

本索引只列高频项，完整错误码列表见 `rustc --explain` 或官方错误索引。读完这一页，高频报错的定位方向你有了速查表：先在这里查方向，再用 `--explain` 看官方详解。
