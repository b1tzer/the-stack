---
type: reference
level: intermediate
---

# Go 常见陷阱速查

按「现象 → 原因 → 规避」查证 Go 社区高频陷阱。适用版本按行标注；本页条目在 Go 1.27.4 上复核。「详述」列指向解释机制的页面。

## 语言语义

| 现象 | 原因 | 规避 | 适用版本 | 详述 |
| :-- | :-- | :-- | :-- | :-- |
| 闭包/goroutine 里全是循环最后一个值 | `for range` 迭代变量复用同一个变量，闭包捕获的是变量 | 把变量作为参数传入闭包 | Go ≤ 1.21；1.22 起每迭代新建变量，不再是问题 | [goroutine 与 channel](../02-language-core/chapter-04-goroutines-channels.md) |
| 接口与 `nil` 比较为 `false`，调用方法却 panic | 接口含动态类型时不是 nil（typed nil）；返回了未初始化的具体类型指针 | 返回错误时返回裸 `nil`，不要返回类型化的 nil 指针 | 所有版本 | [方法、接口与类型系统](../02-language-core/chapter-01-methods-interfaces.md) |
| `string(65)` 输出 `A` 而非 `"65"` | 整型转 `string` 是码点转字符 | 数字转字符串用 `strconv.Itoa` 或 `fmt.Sprint` | 所有版本 | [语法骨架](../01-getting-started/chapter-03-language-basics.md) |
| `s[0]` 拿到的是字节不是字符 | 字符串按字节索引 | 需要按字符遍历用 `[]rune(s)` 或 `for range`（range 按码点走） | 所有版本 | — |
| `defer f(参数)` 的参数在 defer 语句处就求值 | defer 只延迟调用，不延迟参数求值 | 需要延迟求值就包一层闭包 `defer func(){ f(x) }()` | 所有版本 | [函数与错误处理](../01-getting-started/chapter-05-functions-errors.md) |
| `:=` 在嵌套作用域里声明了同名新变量，外层没变 | `:=` 在子作用域总是新建变量 | 外层已有变量时用 `=`；`if err := ...` 的 err 只在块内有效 | 所有版本 | [语法骨架](../01-getting-started/chapter-03-language-basics.md) |

## 复合类型

| 现象 | 原因 | 规避 | 适用版本 | 详述 |
| :-- | :-- | :-- | :-- | :-- |
| `append` 一个切片，「别人的」元素被改了 | 共享底层数组且容量未满，append 原地写入 | 需要独立副本时 `copy`；或 `make` 时把 cap 与 len 对齐 | 所有版本 | [slice 与 map 的底层行为](../02-language-core/chapter-02-slice-map-internals.md) |
| `append` 结果没接住，切片没变 | append 可能返回新数组的视图，原变量仍指向旧数组 | 总是写 `s = append(s, ...)` | 所有版本 | 同上 |
| 小切片存活导致大数组无法被 GC | 切片引用整个底层数组 | 长期持有小片段用 `copy` 复制 | 所有版本 | 同上 |
| 写入 nil map 直接 panic | nil map 没有底层桶 | 声明后 `make` 或用字面量初始化；只读操作对 nil map 安全 | 所有版本 | [复合类型](../01-getting-started/chapter-04-composite-types.md) |
| map 每次遍历顺序不同 | 运行时对迭代加随机起点，刻意不保证顺序 | 需要有序：收集键 → `sort` → 按序取 | 所有版本 | [slice 与 map 的底层行为](../02-language-core/chapter-02-slice-map-internals.md) |
| 并发写 map 直接崩溃 | map 不支持并发写，检测到即 fatal | Mutex/RWMutex 保护，或 `sync.Map`（仅特定场景） | 所有版本 | [共享变量与 sync 包](../02-language-core/chapter-05-shared-variables-sync.md) |

## 并发

| 现象 | 原因 | 规避 | 适用版本 | 详述 |
| :-- | :-- | :-- | :-- | :-- |
| 向已关闭的 channel 发送 → panic | channel 关闭后发送非法 | 发送方负责 close；发送前确认没有其他发送者 | 所有版本 | [goroutine 与 channel](../02-language-core/chapter-04-goroutines-channels.md) |
| 重复 close 同一 channel → panic | 关闭已关闭的 channel 非法 | close 只执行一次；不确定就用 `sync.Once` 包装 | 所有版本 | 同上 |
| goroutine 永久阻塞、内存缓慢增长 | 发送无人接收，或等待永不关闭的 channel | 每个 goroutine 明确退出条件：close、select 超时、Context 取消 | 所有版本 | 同上 |
| 主函数退出，子任务「没执行完」 | 主 goroutine 退出进程即结束 | `sync.WaitGroup` 等待，或主流程接收结果直到齐 | 所有版本 | 同上 |
| 并发计数结果偏小、`-race` 报 DATA RACE | `counter++` 是读改写三步，无同步会交错覆盖 | 原子操作或互斥锁；并发测试必跑 `-race` | 所有版本 | [共享变量与 sync 包](../02-language-core/chapter-05-shared-variables-sync.md) |
| 互斥锁值拷贝后各锁各的 | 锁是结构体字段，值拷贝连锁一起复制 | 含锁类型一律指针传递；`go vet` 可查 | 所有版本 | 同上 |
| `errors.Is` 判断失效 | 包裹错误时用了 `%v`，错误身份丢失 | 包裹用 `%w`；判断用 `errors.Is`/`errors.As`，不比文本 | 所有版本 | [错误处理惯用法](../02-language-core/chapter-03-error-handling.md) |

## 工程

| 现象 | 原因 | 规避 | 适用版本 | 详述 |
| :-- | :-- | :-- | :-- | :-- |
| `imported and not used` 编译失败 | 未使用的导入与局部变量是编译错误（语言特性） | 删掉，或确实要用时加 `_ = x` 占位 | 所有版本 | [语法骨架](../01-getting-started/chapter-03-language-basics.md) |
| 引了第三方库的 `replace` 不生效 | `replace` 只影响主模块构建，不随库发布 | 发布库前删 replace；多模块联调用 `go work` | 所有版本 | [模块与依赖管理](../02-language-core/chapter-07-modules.md) |
| `go.sum` 缺失报错 | 依赖有 go.mod 记录但没有校验和 | `go mod tidy`；`go.sum` 必须提交进仓库 | 所有版本 | 同上 |

## 读完本页后

查完具体陷阱后，机制解释回到正文页；本页会随核心路径与进阶路径的发布持续补充条目。
