---
type: reference
level: intermediate
---

# Go 工具链速查

按任务查证 `go` 命令、调试工具与环境变量的常用用法。条目在 Go 1.27.4 上复核；命令选项以 `go help <命令>` 的输出为准。

## 常用命令

| 命令 | 作用 | 常用形式 |
| :-- | :-- | :-- |
| `go build` | 编译成可执行文件 | `go build .`；`go build -o bin/app ./cmd/app` |
| `go run` | 编译并执行 | `go run .`；`go run main.go` |
| `go test` | 跑测试 | `go test ./...`；`go test -run TestX -v` |
| `go vet` | 静态检查（锁拷贝、格式串、可疑结构） | `go vet ./...` |
| `go fmt` | 格式化代码 | `go fmt ./...` |
| `go mod init/tidy/get/edit` | 模块管理 | `go mod init name`；`go mod tidy`；`go get pkg@v1.2.3` |
| `go env` | 查看/设置环境 | `go env GOPATH GOMODCACHE` |
| `go doc` | 查文档 | `go doc strings.Fields` |
| `go install` | 编译并安装到 `GOBIN` | `go install ./cmd/app` |
| `go clean` | 清理构建缓存 | `go clean -cache` |

## 按任务查

| 任务 | 命令 |
| :-- | :-- |
| 跑全部测试 | `go test ./...` |
| 看测试输出细节 | `go test -v ./...` |
| 跑指定测试/子测试 | `go test -run TestCountWords/重复词` |
| 竞态检测 | `go test -race ./...` |
| 覆盖率 | `go test -cover ./...`；HTML 报告 `go tool cover -html=cover.out` |
| 基准测试 | `go test -bench=. -benchmem ./...` |
| 交叉编译 Linux 二进制 | `GOOS=linux GOARCH=amd64 go build .` |
| 交叉编译 Windows 二进制 | `GOOS=windows GOARCH=amd64 go build -o app.exe .` |
| 看逃逸分析 | `go build -gcflags="-m" .` |
| 看 GC 行为 | `GODEBUG=gctrace=1 go run .` |
| CPU 剖析 | `go test -bench=. -cpuprofile=cpu.prof` 后 `go tool pprof -top cpu.prof` |
| 内存剖析 | `go test -bench=. -memprofile=mem.prof` 后 `go tool pprof -top mem.prof` |
| 更新依赖 | `go get pkg@latest`；随后 `go mod tidy` |
| 升级全部依赖 | `go get -u ./...`（谨慎：主版本跳变需要人工确认） |

## 剖析与调试工具

| 工具 | 用途 | 常用入口 |
| :-- | :-- | :-- |
| `go tool pprof` | 分析 profile 文件 | `-top`、`list 函数名`、`web`（火焰图，需 graphviz） |
| `delve`（`dlv`） | 交互调试器 | `dlv debug .`；断点 `break main.main`；`continue`/`next`/`print` |
| `go tool trace` | 调度器/GC 事件跟踪 | `runtime/trace` 生成 trace 文件后打开 |
| `go tool cover` | 覆盖率 HTML 渲染 | `go tool cover -html=cover.out` |

`delve` 是第三方工具（`go install github.com/go-delve/delve/cmd/dlv@latest`），不在标准工具链内；其余 `go tool` 子命令随 Go 发行。

## 环境变量

| 变量 | 作用 | 默认/示例 |
| :-- | :-- | :-- |
| `GOOS` / `GOARCH` | 交叉编译目标系统/架构 | 本机平台；`GOOS=linux GOARCH=amd64` |
| `GOMAXPROCS` | 调度器 P 数量上限 | CPU 核数 |
| `GOGC` | GC 触发阈值（堆增长百分比） | `100`；`GOGC=off` 关闭自动 GC |
| `GOTOOLCHAIN` | 工具链版本选择 | `auto`；`go1.22.1` 固定版本 |
| `GOPROXY` | 模块代理 | `proxy.golang.org`；内网常设为公司代理 |
| `GOPATH` / `GOMODCACHE` | 源码包目录 / 模块缓存目录 | 默认在用户目录，一般不需手动改 |
| `GOBIN` | `go install` 的安装目录 | `$GOPATH/bin` |
| `GODEBUG` | 运行时调试开关 | `gctrace=1`（GC 日志）、`schedtrace=1000`（调度日志） |

## 版本与更新

| 任务 | 命令 |
| :-- | :-- |
| 查看当前版本 | `go version` |
| 查看模块内记录的 Go 版本 | `go mod edit -json` 或查看 `go.mod` 的 `go` 行 |
| 升级本机工具链 | macOS `brew upgrade go`；其余平台从 go.dev/dl 下载新版覆盖安装 |

## 失败信号速查

| 症状 | 含义 |
| :-- | :-- |
| `go: command not found` | PATH 未生效（见[安装与第一个程序](../01-getting-started/chapter-02-installation.md)） |
| `go.mod file not found in current directory or any parent directory` | 不在模块内，先 `go mod init` |
| `updates to go.mod needed` | 依赖清单过期，`go mod tidy` |
| `build constraints exclude all Go files` | 平台/构建标签不匹配，检查文件名后缀与 `//go:build` 行 |
| `cannot find module providing package ...` | import 了未记录的依赖，`go get` 或 tidy |
| `no required module provides package` | 同上（1.22+ 措辞），先 tidy 再确认版本 |

## 读完本页后

命令细节随时用 `go help <命令>` 查最新帮助；本页覆盖日常开发 90% 的工具链操作，其余情况在[常见陷阱速查](./common-pitfalls.md)与正文页间定位。
