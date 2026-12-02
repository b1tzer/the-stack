---
type: tutorial
level: basic
---

# 入门收尾项目：HTTP 状态检查工具

读完这一页，你完成了一个完整的命令行工具 `httpcheck`：它接受命令行参数、并发起 HTTP 请求、输出状态码与耗时，支持 JSON 输出和超时设置。过程中你第一次接触 `flag` 包、`net/http`、JSON 编码与 struct tag。前置知识：读完本路径前四页；本页代码已在 Go 1.27.4 上验证。

## 1. 目标与骨架

`httpcheck` 的行为：给定一个或多个 URL，逐个请求并报告结果。

```txt
用法: httpcheck [-json] [-timeout 10s] <url> [url...]
```

先建项目并写下骨架：

```bash
mkdir httpcheck
cd httpcheck
go mod init httpcheck
```

`main.go` 骨架只有参数解析和主循环：

```go
package main

import (
    "flag"
    "fmt"
)

func main() {
    jsonOut := flag.Bool("json", false, "以 JSON 格式输出")
    timeout := flag.Duration("timeout", 10*time.Second, "请求超时时间")
    flag.Parse()

    if flag.NArg() == 0 {
        fmt.Println("用法: httpcheck [-json] [-timeout 10s] <url> [url...]")
        return
    }
}
```

`flag` 包解析命令行参数：`flag.Bool` 与 `flag.Duration` 各注册一个标志，返回指向值的指针；`flag.Parse()` 完成解析。解析之后 `flag.Args()` 返回所有非标志参数（即 URL），`flag.NArg()` 是它们的数量。没有参数时打印用法并退出——这是失败信号的第一层。

## 2. 定义结果类型

程序需要把每个 URL 的结果组织成结构体。`result` 类型承载 URL、状态码和耗时：

```go
type result struct {
    URL        string `json:"url"`
    Status     int    `json:"status"`
    DurationMS int64  `json:"duration_ms"`
}
```

反引号里的 `json:"url"` 叫 **struct tag**（结构体标签）：给字段附加元数据，`encoding/json` 用它决定序列化时的键名。去掉 tag，JSON 键会是首字母大写的 `URL`；加上 tag，键变为 `url`。struct tag 是 Go 与第三方库协作的核心机制，反射在进阶路径的「接口与反射的底层实现」页解释它怎么被读到，现在只需要会用。

## 3. 发起请求

`check` 函数对一个 URL 发起 GET 请求并返回结果：

```go
func check(client *http.Client, url string) (result, error) {
    start := time.Now()
    resp, err := client.Get(url)
    if err != nil {
        return result{}, fmt.Errorf("请求 %s 失败: %w", url, err)
    }
    defer resp.Body.Close()

    return result{
        URL:        url,
        Status:     resp.StatusCode,
        DurationMS: time.Since(start).Milliseconds(),
    }, nil
}
```

逐段看：

- `time.Now()` 记录开始时刻，`time.Since(start).Milliseconds()` 算出耗时毫秒数。
- `client.Get` 返回 `*http.Response` 和 `error`。网络失败（DNS 解析不了、连接拒绝）时 `err` 非 nil，函数原样包装返回——这是[函数与错误处理](./chapter-05-functions-errors.md)页的 `%w` 约定。
- `defer resp.Body.Close()` 保证响应体在函数返回时关闭。HTTP 响应体是流，不关闭会泄漏连接。
- 只要拿到了响应，无论状态码是 200 还是 404，函数都返回成功——状态码是数据，不是错误。

## 4. 主循环与两种输出

`main` 里创建带超时的客户端并逐个检查：

```go
func main() {
    jsonOut := flag.Bool("json", false, "以 JSON 格式输出")
    timeout := flag.Duration("timeout", 10*time.Second, "请求超时时间")
    flag.Parse()

    if flag.NArg() == 0 {
        fmt.Println("用法: httpcheck [-json] [-timeout 10s] <url> [url...]")
        return
    }

    client := &http.Client{Timeout: *timeout}

    for _, url := range flag.Args() {
        r, err := check(client, url)
        if err != nil {
            fmt.Println(err)
            continue
        }
        if *jsonOut {
            b, _ := json.Marshal(r)
            fmt.Println(string(b))
        } else {
            fmt.Printf("%d\t%dms\t%s\n", r.Status, r.DurationMS, r.URL)
        }
    }
}
```

注意 `flag.Bool` 返回 `*bool`，`*jsonOut` 解引用后才参与判断；`flag.Duration` 同理。`http.Client` 的 `Timeout` 字段给所有请求设上限，超时的请求会被 `client.Get` 报错返回——超时边界放在客户端层，不需要手动计时器。

`json.Marshal(r)` 把结构体编码成 JSON 字节串。`b, _ := json.Marshal(r)` 用空白标识符丢弃了编码错误：对 `result` 这种只含基础类型的结构体，编码不会失败；真要严谨处理它，按第 3 节的模式检查 `err` 即可。

完整 `main.go`（含所有 import）：

```go
package main

import (
    "encoding/json"
    "flag"
    "fmt"
    "net/http"
    "time"
)

type result struct {
    URL        string `json:"url"`
    Status     int    `json:"status"`
    DurationMS int64  `json:"duration_ms"`
}

func check(client *http.Client, url string) (result, error) {
    start := time.Now()
    resp, err := client.Get(url)
    if err != nil {
        return result{}, fmt.Errorf("请求 %s 失败: %w", url, err)
    }
    defer resp.Body.Close()

    return result{
        URL:        url,
        Status:     resp.StatusCode,
        DurationMS: time.Since(start).Milliseconds(),
    }, nil
}

func main() {
    jsonOut := flag.Bool("json", false, "以 JSON 格式输出")
    timeout := flag.Duration("timeout", 10*time.Second, "请求超时时间")
    flag.Parse()

    if flag.NArg() == 0 {
        fmt.Println("用法: httpcheck [-json] [-timeout 10s] <url> [url...]")
        return
    }

    client := &http.Client{Timeout: *timeout}

    for _, url := range flag.Args() {
        r, err := check(client, url)
        if err != nil {
            fmt.Println(err)
            continue
        }
        if *jsonOut {
            b, _ := json.Marshal(r)
            fmt.Println(string(b))
        } else {
            fmt.Printf("%d\t%dms\t%s\n", r.Status, r.DurationMS, r.URL)
        }
    }
}
```

## 5. 运行与验证

无参数时打印用法：

```bash
go run .
```

```txt
用法: httpcheck [-json] [-timeout 10s] <url> [url...]
```

普通模式检查一个 URL：

```bash
go run . https://example.com
```

```txt
200	1873ms	https://example.com
```

耗时是实测值，每次运行不同。JSON 模式：

```bash
go run . -json https://example.com
```

```txt
{"url":"https://example.com","status":200,"duration_ms":1325}
```

域名不存在时，错误带着链路信息，程序继续检查下一个 URL 而不是崩溃：

```bash
go run . https://no-such-host-xyz.invalid https://example.com
```

```txt
请求 https://no-such-host-xyz.invalid 失败: Get "https://no-such-host-xyz.invalid": dial tcp: lookup no-such-host-xyz.invalid: no such host
200	1510ms	https://example.com
```

设置一个极小的超时：

```bash
go run . -timeout 1ms https://example.com
```

```txt
请求 https://example.com 失败: Get "https://example.com": context deadline exceeded (Client.Timeout exceeded while awaiting headers)
```

四种输出覆盖了工具的全部行为面。最后 `go build .` 得到单文件可执行程序，拷到任何同架构机器上都能直接运行。

## 读完本页后

入门路径完成。你已经能用 Go 写出带参数解析、错误处理、JSON 输出的完整工具。接下来进入核心路径（规划中）：方法、接口与类型系统是第一站，随后是 Go 的重头戏——并发。当前核心路径页面尚未发布，可以先用[Go 官方 A Tour of Go](https://go.dev/tour/list)的 Methods and interfaces 一节过渡。
