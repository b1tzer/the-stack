---
type: howto
level: intermediate
---

# 加速编译的可行手段

读完这一页，你能按「投入小见效快」的顺序应用四类加速手段，并知道每种的适用场景与失败信号。前置知识：读过[编译为什么慢](./chapter-01-compile-time.md)，理解增量构建与单态化。

## 1. 开发阶段用 cargo check

`cargo check` 只做类型检查，不生成机器码，速度远快于 `cargo build`。写代码阶段先 `cargo check` 快速定位类型错误：

```bash
cargo check
```

预期输出末尾：

```txt
Finished `dev` profile [unoptimized + debuginfo] in 1.2s
```

类型错误全部消除后再 `cargo build` 或直接 `cargo run`。这是成本最低、收益最直接的一步——如果你还在用 `cargo build` 查类型错误，改成 `cargo check` 通常能明显缩短等待：每次验证只做类型检查，跳过代码生成与链接。想量化对比，用 `time cargo build` 和 `time cargo check` 各测一次。

**已知缺陷：** `cargo check` 和 `cargo build` 的缓存不共享，`check` 通过后再 `build` 会把类型检查重做一遍（上一章的编译器性能调查结论之一）。所以 `check` 适合「快速验证类型」，不适合「验证完紧接着 build」——那种场景直接 `cargo build` 即可。

## 2. 调整 dev profile

`Cargo.toml` 的 `[profile.dev]` 控制开发构建的优化程度。默认已经偏快，最常用的一组调整是「本地代码保持 0、依赖提到 3」：

```toml
[profile.dev]
# 本地代码保持默认的 opt-level = 0，此段可以不写

[profile.dev.package."*"]
opt-level = 3        # 只把依赖的优化等级提到 3
```

依赖几乎不变、却占了大部分编译时间，把**依赖**的优化等级提到 3、本地代码保持 0：依赖本来就要编译到最优，本地代码保持快速编译。效果因项目而异，先用 `cargo build --timings` 观察再决定：

```bash
cargo build --timings
```

会生成 `target/cargo-timings/cargo-timings.html`，用浏览器打开可以看到每个 crate 的编译耗时，定位到底是谁在拖慢构建。

另一种做法是给本地代码开轻度优化——替换上例中本地代码的设置：

```toml
[profile.dev]
opt-level = 1        # 本地代码轻度优化：通常换来更快的运行、更慢的编译
```

按「更看重编译速度还是运行速度」在两者间选用。profile 的完整配置项见[Cargo 配置参考](../reference/cargo-config.md)。

## 3. 拆分 workspace

把大 crate 拆成多个小 crate，放进一个 workspace，让「改一处只重编一个小 crate」：

```txt
myapp/
├── Cargo.toml          # [workspace] members = ["core", "web", "cli"]
├── core/               # 纯逻辑，很少变
├── web/                # Web 层
└── cli/                # 命令行入口
```

改动 `cli` 里的代码时，`core` 和 `web` 的编译产物被复用，只重编 `cli`。拆分的粒度按「谁和谁一起变」决定（与[模块组织](../02-language-core/chapter-08-modules.md)同理）：改动频繁的边界就是 crate 边界。

**代价：** crate 变多会增加依赖解析和链接的开销，过度拆分反而更慢。从「把稳定的大块逻辑抽成 lib」开始，不要一上来拆几十个 crate。

## 4. 编译缓存与链接器

**sccache 缓存编译结果。** 跨构建、甚至跨机器共享编译缓存。安装并设为编译器包装：

```bash
cargo install sccache --locked
export RUSTC_WRAPPER=sccache
```

之后的 `cargo build` 会命中缓存。适合 CI 或频繁切换分支的场景。首次仍慢，命中后快。

**失败信号：** 设置 `RUSTC_WRAPPER` 后 `cargo build` 报错，先 `unset RUSTC_WRAPPER` 验证是否是 sccache 引起；缓存命中失败不会报错，只会变慢，用 `sccache --show-stats` 看命中率。

**更换链接器。** 大项目里链接阶段占比可观。Linux 上 mold 是最快的链接器；macOS 上系统 `ld` 已较优，本页暂不配置 macOS 的链接器。链接器与平台强相关，配置前先确认工具可用：

```toml
# .cargo/config.toml（Linux；需先安装 mold 与 clang）
[target.x86_64-unknown-linux-gnu]
linker = "clang"
rustflags = ["-C", "link-arg=-fuse-ld=mold"]
```

链接器替换有一定踩坑概率（符号、平台差异），把它放在最后尝试，且仅在确认链接是瓶颈之后。

## 5. 手段选择顺序

| 场景 | 首选手段 |
| :-- | :-- |
| 写代码时查类型错误 | `cargo check` |
| 依赖很多、首次构建慢 | 依赖 `opt-level = 3` + sccache |
| 单 crate 巨大、增量慢 | 拆分 workspace |
| 链接阶段占比高 | 换链接器（Linux mold） |
| 不确定慢在哪 | `cargo build --timings` 先测量 |

读完这一页，你能针对性地加速构建。编译快慢之外，`target/` 目录的体积是另一类头痛——下一章[管理 target 目录与二进制体积](./chapter-03-disk-usage.md)处理磁盘占用。
