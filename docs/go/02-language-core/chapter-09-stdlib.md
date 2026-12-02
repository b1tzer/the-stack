---
type: howto
level: intermediate
---

# 标准库实战

读完这一页，你能完成 Go 后端开发最高频的五个任务：读写文件、JSON 编解码、写 HTTP 服务、处理时间、记结构化日志。每个任务给出最小可用代码、预期输出与关键注意点。前置知识：完成核心路径前四页，会用函数、错误处理和 struct。

## 任务一：读写文件

小文件一次性读写：

```go
data, err := os.ReadFile("input.txt") // 整个文件读进内存
if err != nil {
    fmt.Println("读取失败:", err)
    return
}

err = os.WriteFile("output.txt", data, 0o644)
```

`os.WriteFile` 的第三个参数是文件权限位（Unix 惯例），`0o644` 是属主可读写、其他人只读。

**大文件不要用 `ReadFile`**——它把整个文件读进内存。逐行处理用 `bufio.Scanner`：

```go
f, err := os.Open("big.log")
if err != nil {
    fmt.Println("打开失败:", err)
    return
}
defer f.Close()

scanner := bufio.NewScanner(f)
for scanner.Scan() {
    line := scanner.Text() // 一行
}
if err := scanner.Err(); err != nil {
    fmt.Println("读取失败:", err)
}
```

`scanner.Err()` 检查是必须的：读到大文件中途出错时，`Scan` 返回 false 的循环会静默退出，错误信息只有 `Err()` 能给出。

## 任务二：JSON 编解码

`encoding/json` 用 struct 和 tag 定义映射关系：

```go
type Todo struct {
    ID    int       `json:"id"`
    Title string    `json:"title"`
    Done  bool      `json:"done"`
    DueAt time.Time `json:"due_at"`
}
```

编码：`json.Marshal` 返回字节串，`time.Time` 自动编码为 RFC 3339 格式。

```go
due, _ := time.Parse("2006-01-02", "2026-12-05")
todo := Todo{ID: 1, Title: "写文档", DueAt: due}
b, err := json.Marshal(todo)
fmt.Println(string(b))
```

```txt
{"id":1,"title":"写文档","done":false,"due_at":"2026-12-05T00:00:00Z"}
```

解码：`json.Unmarshal` 把字节串填进 struct。

```go
input := []byte(`{"id": 2, "title": "复习 Go", "done": true}`)
var decoded Todo
if err := json.Unmarshal(input, &decoded); err != nil {
    fmt.Println("解码失败:", err)
    return
}
```

两个注意点：

- **未知字段默认忽略**：输入里有 struct 没有的字段时，`Unmarshal` 不报错、跳过它。这是 API 向前兼容的默认行为；要「拒绝未知字段」才需要额外配置 `DisallowUnknownFields`。
- **零值字段不编码**：加 `json:"done,omitempty"` 后，`Done == false` 的字段不出现在输出里——输出会随数据变化，下游解析时注意字段可能缺失。

解码失败的典型信号：`invalid character 'x' looking for beginning of value`（输入不是合法 JSON）。JSON 里的类型与 struct 字段类型不匹配（如数字字段收到字符串）也会报错，信息里带字段名。

## 任务三：写 HTTP 服务

`net/http` 的最小服务：`ServeMux` 做路由，`HandlerFunc` 定义处理函数。

```go
func helloHandler(w http.ResponseWriter, r *http.Request) {
    name := r.URL.Path[len("/hello/"):]
    if name == "" {
        name = "世界"
    }
    fmt.Fprintf(w, "Hello, %s!\n", name)
}

func main() {
    mux := http.NewServeMux()
    mux.HandleFunc("/hello/", helloHandler)

    fmt.Println("监听 127.0.0.1:8080")
    if err := http.ListenAndServe("127.0.0.1:8080", mux); err != nil {
        fmt.Println("启动失败:", err)
    }
}
```

`go run` 后请求：

```bash
curl http://127.0.0.1:8080/hello/Go
```

```txt
Hello, Go!
```

两个注意点：

- `/hello/` 结尾带斜杠的路径是**前缀匹配**：`/hello/Go`、`/hello/anything` 都会命中；`/hello`（不带斜杠）则要求精确匹配。
- 端口被占用时 `ListenAndServe` 返回错误：`listen tcp 127.0.0.1:8080: bind: address already in use`。它是可恢复的普通错误，处理方式由你决定（换端口或退出）。

处理函数不需要任何框架：标准库的 `net/http` 就是生产可用的。返回 JSON 的标准组合是本任务 + 任务二——`json.Marshal` 后写进 `w`。

## 任务四：处理时间

Go 的日期格式不是 `YYYY-MM-DD`，而是**参考时间的各字段**：`2006-01-02 15:04:05`（2006 年 1 月 2 日下午 3 点 4 分 5 秒）。这个时间每个数字位都不同，靠「数字位置」表达格式。

```go
now := time.Now()
fmt.Println("默认格式:", now)                                 // 2026-12-02 12:43:18.634121 +0800 CST
fmt.Println("自定义格式:", now.Format("2006-01-02 15:04:05")) // 2026-12-02 12:43:18
```

字符串转时间：

```go
t, err := time.Parse("2006-01-02", "2026-12-05")
if err != nil {
    fmt.Println("解析失败:", err)
    return
}
fmt.Println(t)
```

失败信号：布局与字符串不匹配时报 `parsing time "..." as "...": cannot parse ...`。写错布局数字（比如把月写成 `1`）不会报语法错，只会得到错误的结果——布局必须逐位对照参考时间。

## 任务五：结构化日志

Go 1.21 起用 `log/slog`（替代老 `log` 包）记结构化日志：

```go
import "log/slog"

slog.Info("请求完成", "url", "/api/list", "status", 200)
```

```txt
2026/12/02 12:43:18 INFO 请求完成 url=/api/list status=200
```

`Info` 后面的参数是「键, 值, 键, 值」成对出现的属性。相比老 `log` 的纯文本，结构化日志的字段是数据——能被收集系统解析、按字段检索。老 `log` 包仍然存在，但新项目默认 `slog`。

`Error` 级别多一个错误参数：

```go
slog.Error("写入失败", "file", "out.txt", "err", err)
```

默认输出到标准错误。日志级别过滤、JSON 输出格式等配置在 `slog.New` 时指定，此处不展开。

## 读完本页后

你已经覆盖 Go 后端开发的高频任务面。核心路径到此完成：需要查坑时先看[常见陷阱速查](../reference/common-pitfalls.md)，进阶路径（GMP 调度器、GC、内存模型等）规划中。
