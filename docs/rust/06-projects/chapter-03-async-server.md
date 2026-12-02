---
type: tutorial
level: advanced
---

# 项目三：异步 HTTP 服务

读完这一页，你用 tokio 重写了上一章的 HTTP 服务，理解同步版与异步版在并发模型上的差异。前置知识：读完[Tokio 运行时](../04-async/chapter-05-tokio.md)和上一章[同步 HTTP 服务](./chapter-02-http-server.md)。

## 1. 目标与准备

功能与上一章相同：监听 `127.0.0.1:7878`，返回固定响应。区别是并发模型：不阻塞线程、每个连接一个轻量任务。创建项目并加 tokio：

```bash
cargo new async-server
cd async-server
cargo add tokio --features full
```

## 2. 异步监听与读写

tokio 提供异步版的 `TcpListener` 和 `TcpStream`，读写都是 `.await`：

```rust
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

async fn handle_client(mut stream: TcpStream) {
    let mut buffer = [0; 1024];
    let n = stream.read(&mut buffer).await.expect("读取失败");

    let request_line = String::from_utf8_lossy(&buffer[..n])
        .lines()
        .next()
        .unwrap_or("")
        .to_string();
    println!("请求：{request_line}");

    let body = "你好，来自异步 Rust 的问候！";
    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\n\r\n{}",
        body.len(),
        body
    );

    stream.write_all(response.as_bytes()).await.expect("写入失败");
}

#[tokio::main]
async fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").await.expect("绑定端口失败");
    println!("监听 127.0.0.1:7878");

    loop {
        let (stream, _) = listener.accept().await.expect("接受连接失败");
        tokio::spawn(handle_client(stream));
    }
}
```

运行后 curl 访问：

```bash
curl http://127.0.0.1:7878/
```

预期输出：

```txt
你好，来自异步 Rust 的问候！
```

## 3. 与同步版的三处差异

对比上一章，改动集中在三处：

**`bind` 都返回 `Result`，异步版还要 `.await`。** 同步版 `TcpListener::bind` 返回 `Result`，上一章用 `.expect` 处理即可；异步版除返回 `Result` 外还是异步函数，绑定需要 `.await`。`incoming()` 也换成 `accept().await`——每次等待一个连接，等待期间不占用线程。

**读写要 `.await`。** `read` 和 `write_all` 都是异步的，数据没就绪时挂起任务而不是阻塞线程。

**`thread::spawn` 换成 `tokio::spawn`。** 同步版每个连接一个操作系统线程；异步版每个连接一个**任务**（task），运行在少量工作线程上。这是两者最本质的差异：异步版可以用几个线程支撑成千上万的连接。

## 4. 并发模型对比

| | 同步多线程（上一章） | 异步（本章） |
| :-- | :-- | :-- |
| 每个连接的执行单元 | 操作系统线程 | tokio 任务 |
| 线程数 | 等于连接数 | 固定几个工作线程 |
| 等待 I/O 时 | 线程阻塞 | 任务挂起，线程去跑别的任务 |
| 连接很多时的开销 | 线程创建与切换成本高 | 任务很轻，可支撑海量连接 |
| 适用场景 | 连接数少、模型简单 | 大量连接、大量 I/O 等待（网络服务） |

异步版在「大量连接、大量等待」的场景下优势明显，这也是 Web 服务普遍用异步模型的原因。它换来的复杂度在[异步系列](../04-async/chapter-01-future-model.md)里已经系统讲过：`Send` 约束、`Pin`、取消安全。

## 5. 加上并发上限

`tokio::spawn` 对连接数来者不拒，恶意或突发流量可能撑爆资源。用 `Semaphore` 限制同时处理的连接数（见[异步生态实践](../04-async/chapter-06-ecosystem.md)）。下面整体替换第 2 节的 `main`——`handle_client` 与 `TcpListener` 的导入沿用第 2 节，文件顶部再加两个 `use`：

```rust
use std::sync::Arc;
use tokio::sync::Semaphore;

#[tokio::main]
async fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").await.expect("绑定端口失败");
    let semaphore = Arc::new(Semaphore::new(100));   // 同时最多 100 个连接
    println!("监听 127.0.0.1:7878（并发上限 100）");

    loop {
        let (stream, _) = listener.accept().await.expect("接受连接失败");
        let permit = semaphore.clone().acquire_owned().await.expect("信号量关闭");

        tokio::spawn(async move {
            let _permit = permit;   // 持有许可，任务结束时归还
            handle_client(stream).await;
        });
    }
}
```

超过 100 个并发连接时，新的 `acquire_owned().await` 会挂起，直到有任务完成释放许可。这是生产服务的基本防护。

## 6. 收尾

到这里，你完成了从命令行工具到异步网络服务的三个项目。它们分别对应三个层次的技能：CLI 工具整合了语言核心，同步服务整合了线程并发，异步服务整合了异步系列的全部知识。

真实生产环境会用现成的 Web 框架（`axum`、`actix-web`），它们内部用的正是你上面手写的机制——`TcpListener`、任务、信号量。理解了手写版本，用框架时就能看清每个配置项背后的含义。

读完这一页，实战项目系列结束。需要查具体类型或错误码时，转到[参考速查](../reference/std-types.md)。
