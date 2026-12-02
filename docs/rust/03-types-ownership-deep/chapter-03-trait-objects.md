---
type: explanation
level: intermediate
---

# Trait 对象与多态

读完这一页，你能用 `dyn Trait` 把不同类型的值放进同一个集合、理解静态分发与动态分发的取舍，并知道对象安全规则限制了哪些 Trait 能作为对象。前置知识：读过[泛型与 Trait](../02-language-core/chapter-05-generics-traits.md)和[智能指针与内部可变性](./chapter-02-smart-pointers.md)。

## 1. 泛型解决不了的问题

[泛型与 Trait](../02-language-core/chapter-05-generics-traits.md)一章的 `fn notify<T: Summary>(item: &T)` 是**静态分发**：编译器为每种具体的 `T` 生成一份代码。这带来最佳性能，但要求类型在编译期确定。

有些场景类型在编译期定不下来。比如图形界面里，用户运行时才决定往画布上放矩形还是圆形；再比如插件系统加载外部代码。这些场景需要一种「运行时才知道具体类型」的引用——这就是 **trait 对象**，语法是 `dyn Trait`：

```rust
trait Draw {
    fn draw(&self);
}

struct Rectangle;
struct Circle;

impl Draw for Rectangle {
    fn draw(&self) {
        println!("画一个矩形");
    }
}

impl Draw for Circle {
    fn draw(&self) {
        println!("画一个圆");
    }
}

fn main() {
    // 不同具体类型放进同一个集合
    let shapes: Vec<Box<dyn Draw>> = vec![
        Box::new(Rectangle),
        Box::new(Circle),
    ];

    for shape in &shapes {
        shape.draw();
    }
}
```

输出：

```txt
画一个矩形
画一个圆
```

`Box<dyn Draw>` 读作「存放任意实现了 `Draw` 的类型的 Box」。`dyn` 关键字标明这是动态分发。`Vec<Box<dyn Draw>>` 里每个元素的具体类型可以不同，这正是泛型 `Vec<T>` 做不到的——泛型要求所有元素同一类型。

`&dyn Draw`（借用）和 `Box<dyn Draw>`（拥有）是最常用的两种形态，选择取决于谁持有所有权。

## 2. 动态分发如何工作

trait 对象在运行时不携带具体类型信息，靠**虚表**（vtable）调度方法。一个 trait 对象由两个指针组成：

- **数据指针**：指向实际的值。
- **虚表指针**：指向一张表，表里存着该类型对 Trait 每个方法的实现地址。

调用 `shape.draw()` 时，运行时查虚表找到对应实现再调用。与静态分发的区别：

| | 泛型（静态分发） | trait 对象（动态分发） |
| :-- | :-- | :-- |
| 类型何时确定 | 编译期，每个 `T` 生成一份代码 | 运行期，一份代码处理所有类型 |
| 运行时开销 | 无，可能内联 | 一次虚表查找（间接调用） |
| 二进制体积 | 每种类型一份代码，更大 | 通常一份代码，更小 |
| 集合存放不同实现 | 不行，`Vec<T>` 要求同一类型 | 可以，`Vec<Box<dyn Draw>>` |

经验法则：类型集合在编译期已知、且调用频繁时用泛型；类型集合运行时才确定、或想减小二进制体积时用 trait 对象。

## 3. 对象安全

不是所有 Trait 都能做成对象。**对象安全**规则要求：把 Trait 当作 `dyn Trait` 使用时，编译器必须能从 Trait 本身确定每个方法的调用方式。两类典型的破坏对象安全的写法：

- **泛型方法**。方法带类型参数时，虚表要为每种 `T` 存一份实现，做不到：

```rust
trait Maker {
    fn make<T>(&self) -> T;   // 泛型方法：Maker 不是对象安全的
}
```

- **返回 `Self` 的方法**。返回类型是「实现者自己」，而 trait 对象不知道具体类型：

```rust
trait Cloner {
    fn duplicate(&self) -> Self;   // 返回 Self：Cloner 不是对象安全的
}
```

违反对象安全时，编译器会明确报错并指出原因。修法通常是重新设计 Trait（去掉泛型方法、改用返回 trait 对象），或者放弃 trait 对象改用泛型。以 `Cloner` 为例，把返回类型从 `Self` 换成 trait 对象就恢复了对象安全：

```rust
trait Cloner {
    fn duplicate(&self) -> Box<dyn Cloner>;   // 返回 Box<dyn Cloner>：对象安全
}
```

`Box<dyn Cloner>` 是固定大小的指针，虚表无需知道具体类型，调用方式就能从 Trait 本身确定。

## 4. 与泛型的配合：impl Trait 参数

函数参数写 `impl Trait` 是静态分发（泛型的语法糖），接收 `&dyn Trait` 才是动态分发：

```rust
fn draw_once(item: &impl Draw) {   // 静态分发
    item.draw();
}

fn draw_once_dyn(item: &dyn Draw) { // 动态分发
    item.draw();
}

fn main() {
    let rect = Rectangle;
    draw_once(&rect);
    draw_once_dyn(&rect);
}
```

输出：

```txt
画一个矩形
画一个矩形
```

两个函数从调用方的角度看几乎一样，差异只在编译产物和类型灵活性上。绝大多数函数参数用 `impl Trait` 就够；`dyn Trait` 保留给「类型要放到运行时确定的集合里」的场景。

读完这一页，你理解了 Rust 的多态两条路径。trait 对象在并发里也会出现（比如跨线程传递不同类型的工作单元）。下一章[线程并发](./chapter-04-threads.md)讲 Rust 如何保证线程安全——`Send` 与 `Sync` 是那里最核心的两个 Trait。
