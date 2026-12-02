---
type: howto
level: intermediate
---

# Context：取消、超时与传值

读完这一页，你能用 `context.Context` 给请求设置超时、显式取消进行中的操作、把取消信号传给自实现的阻塞代码，并知道 Context 传值的边界。前置知识：读完[goroutine 与 channel](./chapter-04-goroutines-channels.md)，会用 select。

`context.Context` 承载一个请求范围内的三样东西：**取消信号**、**截止时间**、**键值对**。它解决的核心问题是[goroutine 泄漏](./chapter-04-goroutines-channels.md#goroutine-leak)：请求已经被客户端放弃，服务端却还在算。

## 任务一：给 HTTP 请求设置超时

`context.WithTimeout` 派生一个带截止时间的 Context，`http.NewRequestWithContext` 把它绑到请求上：

```go
ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
defer cancel()

req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://example.com", nil)
if err != nil {
    fmt.Println("构造请求失败:", err)
    return
}
resp, err := http.DefaultClient.Do(req)
if err != nil {
    fmt.Println("请求失败:", err)
    return
}
defer resp.Body.Close()
fmt.Println("状态码:", resp.StatusCode)
```

预期输出 `状态码: 200`。把超时改成 `1*time.Millisecond` 再跑，预期输出：

```txt
请求失败: Get "https://example.com": context deadline exceeded (Client.Timeout exceeded while awaiting headers)
```

失败信号是错误文本里的 `context deadline exceeded`——超时与连接拒绝、DNS 失败一样，都是普通 error，按正常错误处理路径走。

`defer cancel()` 必须写：`WithTimeout` 返回的 `cancel` 及时调用可以立刻释放 Context 关联的定时器资源。漏掉 cancel 不会立刻出错，但会让定时器在超时前一直存活——累积起来是资源泄漏。

## 任务二：显式取消进行中的操作

`context.WithCancel` 派生可手动取消的 Context：

```go
ctx, stop := context.WithCancel(context.Background())
go func() {
    <-ctx.Done()               // 等待取消信号
    fmt.Println("慢任务被取消")
}()
stop()                        // 发出取消信号
time.Sleep(10 * time.Millisecond) // 给 goroutine 打印的时间
```

预期输出 `慢任务被取消`。`ctx.Done()` 返回的 channel 在取消或超时时关闭——**用关闭而不是发送值**当信号，所以所有等待者同时醒来，不占缓冲。

取消是不可逆的：一旦 `Done` 关闭，无法重新启用。需要新一轮工作就派生新的 Context。

## 任务三：让取消沿着调用链传播

Context 的派生关系是树：取消父 Context，所有派生的子 Context 一起取消。

```go
parent, cancelParent := context.WithCancel(context.Background())
child, _ := context.WithCancel(parent)
cancelParent()
select {
case <-child.Done():
    fmt.Println("父取消后，子 ctx 也已取消")
default:
    fmt.Println("子 ctx 未被取消（不应出现）")
}
```

预期输出第一行。这是服务端的标准形态：`main` 里 `signal.NotifyContext` 监听进程退出信号，把根 Context 一路传进每个请求处理器，进程退出时所有在途请求同时收到取消。

## 任务四：把取消信号接进自实现的阻塞代码

Context 只提供信号，不强制任何代码遵守。你自己的阻塞循环要主动检查它：

```go
func doWork(ctx context.Context) error {
    for {
        select {
        case <-ctx.Done():
            return ctx.Err() // context.Canceled 或 context.DeadlineExceeded
        default:
            // 做一小步工作……
        }
    }
}
```

`select` 的 `default` 让检查变成非阻塞：每步工作之间瞥一眼取消信号，不耽误干活。长期运行的循环、手动重试、批量任务，都要留这个检查口。

## 任务五：在请求范围内传值

`context.WithValue` 往 Context 挂键值对，随 Context 传播：

```go
type userKey struct{}

ctx := context.WithValue(context.Background(), userKey{}, "user-42")
```

两条边界，违反会造成隐蔽问题：

- **不要用 Context 传业务参数**。函数需要什么参数就写在签名里；Context 只放「横切整个请求」的值：请求 ID、追踪 ID、鉴权后的用户身份。
- **键用自定义类型，不用字符串**。`userKey{}` 这种包内私有类型保证其他包不会撞键；用字符串 `"user"` 当键，两个包各自 WithValue 会互相覆盖。

## 惯例清单

| 规则 | 原因 |
| :-- | :-- |
| Context 是函数的**第一个参数**，名字就叫 `ctx` | 约定，标准库和所有框架一致 |
| 不把 Context 存进 struct 字段 | Context 的生命周期属于单次请求，不属于对象；官方建议显式逐层传递 |
| 没有现成 Context 时用 `context.Background()`；占位用 `context.TODO()` | Background 是根节点；TODO 标记「这里以后要传真的」 |
| `WithTimeout` 与 `WithCancel` 返回的 cancel 一律 `defer cancel()` | 及时释放定时器资源 |

## 读完本页后

你已经掌握 Context 的取消、超时与传值。下一步读[模块与依赖管理](./chapter-07-modules.md)，把程序拆成可复用、可发布的模块。
