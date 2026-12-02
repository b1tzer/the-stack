---
type: tutorial
level: basic
---

# 安装 Go 并跑通第一个程序

读完这一页，你的机器上有了可用的 Go 工具链，并且你已经跑通了第一个程序，能区分 `go run` 与 `go build`。前置知识：会用终端执行命令。本页步骤在 Go 1.27.4（macOS，Apple Silicon）上验证；命令输出因机器而异，但结构一致。

## 1. 安装

按操作系统选一种方式：

**macOS**，用 Homebrew：

```bash
brew install go
```

**Linux**，从 [go.dev/dl](https://go.dev/dl/) 下载官方 tarball 后解压并加入 `PATH`：

```bash
tar -C /usr/local -xzf go1.27.4.linux-amd64.tar.gz
echo 'export PATH=$PATH:/usr/local/go/bin' >> ~/.bashrc
source ~/.bashrc
```

**Windows**，从 [go.dev/dl](https://go.dev/dl/) 下载官方 MSI 安装器，一路下一步即可。安装器会自动设置 `PATH`。

也可以在任意平台直接从官网下载安装包，不依赖包管理器。版本号以 [go.dev/dl](https://go.dev/dl/) 页面列出的最新稳定版为准。

## 2. 验证安装

新开一个终端，执行：

```bash
go version
```

预期输出类似：

```txt
go version go1.27.4 darwin/arm64
```

`darwin/arm64` 表示 macOS + Apple Silicon 平台，你的机器上会是 `linux/amd64`、`windows/amd64` 等组合。

**如果失败**：最常见的错误是 `zsh: command not found: go`。原因是当前 shell 没加载新写入的 `PATH`。先确认安装位置下确实有 `go` 可执行文件，然后重开终端；macOS 的 Homebrew 用户执行 `brew doctor` 检查安装状态。

不需要配置 `GOPATH`，也不需要设置 `GO111MODULE`。这两项是 Go 1.13 之前的老教程遗留：现在模块模式默认开启，构建缓存和依赖缓存的位置由 Go 自动管理，可以用下面的命令查看：

```bash
go env GOPATH GOMODCACHE
```

预期输出两行路径，分别存放源码包和下载的依赖。

## 3. 第一个程序

创建一个项目目录并初始化模块：

```bash
mkdir hello
cd hello
go mod init hello
```

预期输出：

```txt
go: creating new go.mod: module hello
```

`go mod init hello` 在当前目录生成了 `go.mod` 文件，声明这个目录是一个叫 `hello` 的模块。每个 Go 项目的第一步都是它，模块机制在核心路径的「模块与依赖管理」页展开，现在只需要执行。

用编辑器在 `hello/` 下新建 `main.go`，内容：

```go
package main

import "fmt"

func main() {
    fmt.Println("Hello, 世界")
}
```

回到终端执行：

```bash
go run .
```

预期输出：

```txt
Hello, 世界
```

这个程序包含了一个 Go 程序的最小骨架：`package main` 声明包名，`import "fmt"` 引入格式化输出包，`func main()` 是程序入口。骨架的每一部分在[语法骨架](./chapter-03-language-basics.md)页逐一展开，现在只需要知道它们能跑。

## 4. 编译成可执行文件

`go run` 是编译加执行一步完成，适合开发时快速验证。要得到独立的可执行文件，用 `go build`：

```bash
go build .
```

执行后目录下多出一个名为 `hello` 的可执行文件（Windows 上是 `hello.exe`）。运行它：

```bash
./hello
```

预期输出与 `go run .` 相同。这个可执行文件是静态链接的：拷贝到另一台同架构、同操作系统的机器上可以直接运行，目标机器不需要安装 Go。这正是 Go 部署简单的来源——本文后续页面的所有示例都既可以用 `go run` 验证，也可以 `go build` 后运行产物。

## 5. 失败排查清单

| 症状 | 原因与处理 |
| :-- | :-- |
| `command not found: go` | `PATH` 未生效。重开终端；仍失败则检查安装步骤，确认 `go` 可执行文件实际位置 |
| `go: go.mod file not found` | 当前目录不在模块内。回到有 `go.mod` 的目录执行，或先 `go mod init` |
| 编辑器里 `fmt` 报「导入错误」 | 编辑器没识别模块。用支持 gopls 的编辑器（VS Code 装 Go 扩展，或 GoLand）打开项目根目录 |
| `go run .` 报语法错误 | 检查 `main.go` 是否与示例逐字符一致，Go 对花括号位置有固定格式要求 |

## 读完本页后

工具链已就绪，`go run` 与 `go build` 的区别也清楚了。下一步读[语法骨架](./chapter-03-language-basics.md)，把这个 Hello World 拆开，逐块学会 Go 的基础语法。
