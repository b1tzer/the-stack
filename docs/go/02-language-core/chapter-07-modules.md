---
type: howto
level: intermediate
---

# 模块与依赖管理

读完这一页，你能创建模块、添加与移除依赖、理解 `go.mod` 与 `go.sum` 的分工，并用 `replace` 在开发期替换依赖。前置知识：完成入门路径，知道 `go mod init` 和 `go run` 的用法。

## 模块是什么

模块是 Go 代码的发布单位：一个目录树加上根目录的 `go.mod` 文件。`go.mod` 声明模块路径（导入他人代码用的名字）和 Go 版本。从入门路径的 hello 项目看：

```txt
module hello

go 1.27
```

第一行的 `hello` 是模块路径。发布到公共仓库时它通常是仓库地址（如 `github.com/you/hello`），别人 `go get` 后用这个路径 import。

## 任务一：依赖本地模块

拆两个模块演示依赖关系：`greeter` 提供问候函数，`app` 引用它。目录结构：

```txt
workspace/
├── app/
│   ├── go.mod        # module example.com/app
│   └── main.go
└── greeter/
    ├── go.mod        # module example.com/greeter
    └── greeter.go
```

`greeter/greeter.go`：

```go
package greeter

import "fmt"

func Hello(name string) string {
    return fmt.Sprintf("你好，%s！", name)
}
```

`app/main.go`：

```go
package main

import (
    "fmt"

    "example.com/greeter"
)

func main() {
    fmt.Println(greeter.Hello("Go"))
}
```

在 `app/` 里执行：

```bash
go mod edit -replace example.com/greeter=../greeter
go mod tidy
go run .
```

预期输出：

```txt
你好，Go！
```

`replace` 把模块路径指向本地目录，开发期不需要发布 greeter。之后的 `go.mod` 长这样：

```txt
module example.com/app

go 1.27.4

replace example.com/greeter => ../greeter

require example.com/greeter v0.0.0-00010101000000-000000000000
```

`require` 里那串 `v0.0.0-...` 是 replace 的占位版本：本地模块没有版本号。**`replace` 是开发工具，不该进入发布的库**——你的库被别人 import 时，他们的构建会忽略你的 `replace`，导致解析失败。发布前删掉 replace，让依赖走真实版本。

## 任务二：添加第三方依赖

`go get` 拉取并记录依赖。给 app 加一个终端上色库：

```bash
cd app
go get github.com/fatih/color@latest
```

```txt
go: added github.com/mattn/go-isatty v0.0.20
go: added golang.org/x/sys v0.42.0
```

`@latest` 显式要最新版（也可以 `@v1.18.0` 指定版本）。`main.go` 改成：

```go
package main

import (
    "example.com/greeter"
    "github.com/fatih/color"
)

func main() {
    color.Green(greeter.Hello("Go"))
}
```

再执行 `go mod tidy` 并运行。`go mod tidy` 干两件事：把代码里 import 但没写进 `go.mod` 的依赖补上，把 `go.mod` 里不再使用的依赖删掉。**每次增删 import 后跑一遍 tidy，保持依赖清单干净。** 此时 `go.mod` 的 require 分成了两个块：

```txt
require (
    example.com/greeter v0.0.0-00010101000000-000000000000
    github.com/fatih/color v1.19.0
)

require (
    github.com/mattn/go-colorable v0.1.14 // indirect
    github.com/mattn/go-isatty v0.0.20 // indirect
    golang.org/x/sys v0.42.0 // indirect
)
```

直接 import 的依赖在上块；`// indirect` 标记的间接依赖在下块，是 color 自己需要的库。

## go.sum 是什么

同目录的 `go.sum` 记录每个依赖**每个版本的 SHA-256 校验和**：

```txt
github.com/fatih/color v1.19.0 h1:Zp3PiM21/9Ld6FzSKyL5c/BULoe/ONr9KlbYVOfG8+w=
github.com/fatih/color v1.19.0/go.mod h1:zNk67I0ZUT1bEGsSGyCZYZNrHuTkJJB+r6Q9VuMi0LE=
```

每次构建时 Go 校验下载内容与 `go.sum` 一致，防止依赖内容被篡改。**`go.sum` 必须提交进版本库**，它与 `go.mod` 一样是仓库的一部分。

## 失败信号

| 症状 | 原因 | 处理 |
| :-- | :-- | :-- |
| `no required module provides package ...` | import 了依赖但没 `go get` / 没 tidy | 执行 `go mod tidy` |
| `missing go.sum entry` | 有 go.mod 记录但没有校验和 | `go mod tidy` 补全 |
| `module ... found, but does not contain package ...` | 版本选错了（比如要的包在更高版本才存在） | 用 `go get pkg@版本` 显式升级 |
| `updates to go.mod needed; to update it: go mod tidy` | 构建前检测到清单过期（Go 1.16+ 的硬检查） | 按提示执行 tidy |
| `imported and not used` | 加了 import 但代码没用上 | 删 import 或用上它；这是编译错误不是警告 |

## 版本选择速览

- **语义化版本**：`go get pkg@v1.18.0` 指定精确版本；`@latest` 取最新。
- **伪版本**：依赖直接引用未打 tag 的 commit 时，版本号形如 `v0.0.0-20240101120000-abcd1234`，由时间戳加 commit 哈希组成。
- **最小版本选择**：多个依赖需要同一个库的不同版本时，Go 默认选**最大需求的版本**（不是最新版），保证兼容的前提下少升级。
- **`go work`**：多模块联调的官方方案（`go work init ./app ./greeter`），比 replace 更适合「本地同时改多个模块」的场景。当前 `replace` 只用于临时替换。

## 读完本页后

你已经掌握模块的基础工作流：建模块、引本地依赖、`go get`、`go mod tidy`、校验和与失败信号。下一步读[测试](./chapter-08-testing.md)，给你写的函数补上自动化验证。
