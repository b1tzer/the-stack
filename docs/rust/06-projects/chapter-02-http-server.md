---
type: tutorial
level: intermediate
---

# 项目二：同步多线程 HTTP 服务

读完这一页，你完成了一个多线程 HTTP 服务器：监听端口、接收连接、每个连接用一个线程处理。过程中你整合了 `TcpListener`、线程与 `Arc` 共享。前置知识：读完[线程并发](../03-types-ownership-deep/chapter-04-threads.md)和[错误处理](../02-language-core/chapter-07-error-handling.md)。

## 1. 目标与准备

服务监听 `127.0.0.1:7878`，对任意请求返回一段固定文本。用 curl 或浏览器访问能看到响应。创建项目：

```bash
cargo new http-server
cd http-server
```

## 2. 监听端口

`TcpListener::bind` 绑定地址并监听。`incoming()` 返回一个迭代器，逐个产出连接：

```rust
use std::net::TcpListener;

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").expect("绑定端口失败");
    println!("监听 127.0.0.1:7878");

    for stream in listener.incoming() {
        let stream = stream.expect("接受连接失败");
        println!("收到连接");
    }
}
```

运行后程序会阻塞在 `incoming()` 循环里，等待连接。另开一个终端访问：

```bash
curl http://127.0.0.1:7878/
```

服务端终端会打印「收到连接」，随后循环体结束、`stream` 被关闭，连接立即断开。curl 收不到任何响应字节，立刻报错退出（本机实测为 `curl: (56) Recv failure: Connection reset by peer`，部分环境是 `curl: (52) Empty reply from server`），不会一直等待——这是预期行为：这一节的服务还没有写响应，下一步才加上。按 `Ctrl+C` 结束服务。

## 3. 读取请求并返回响应

每个连接是一个 `TcpStream`，可以读请求、写响应。HTTP 响应的格式是「状态行 + 头部 + 空行 + 正文」：

```rust
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};

fn handle_client(mut stream: TcpStream) {
    let mut buffer = [0; 1024];
    let n = stream.read(&mut buffer).expect("读取失败");

    let request_line = String::from_utf8_lossy(&buffer[..n])
        .lines()
        .next()
        .unwrap_or("")
        .to_string();
    println!("请求：{request_line}");

    let body = "你好，来自 Rust 的问候！";
    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\n\r\n{}",
        body.len(),
        body
    );

    stream.write_all(response.as_bytes()).expect("写入失败");
    stream.flush().expect("刷新失败");
}

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").expect("绑定端口失败");
    println!("监听 127.0.0.1:7878");

    for stream in listener.incoming() {
        let stream = stream.expect("接受连接失败");
        handle_client(stream);
    }
}
```

重新运行，再 curl：

```bash
curl http://127.0.0.1:7878/
```

预期输出（响应正文）：

```txt
你好，来自 Rust 的问候！
```

服务端打印请求行，形如 `请求：GET / HTTP/1.1`。

`Content-Length` 必须是正文的**字节数**。这里用 `body.len()`（`String::len` 返回字节数）自动计算，避免手数中文占几个字节。

## 4. 多线程：每个连接一个线程

现在服务一次只能处理一个连接——处理期间别的连接在排队。改成每个连接派一个线程：

```rust
use std::net::{TcpListener, TcpStream};
use std::thread;

fn handle_client(mut stream: TcpStream) {
    use std::io::{Read, Write};
    let mut buffer = [0; 1024];
    let n = stream.read(&mut buffer).expect("读取失败");

    let request_line = String::from_utf8_lossy(&buffer[..n])
        .lines()
        .next()
        .unwrap_or("")
        .to_string();
    println!("请求：{request_line}");

    let body = "你好，来自 Rust 的问候！";
    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\n\r\n{}",
        body.len(),
        body
    );

    stream.write_all(response.as_bytes()).expect("写入失败");
    stream.flush().expect("刷新失败");
}

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").expect("绑定端口失败");
    println!("监听 127.0.0.1:7878");

    for stream in listener.incoming() {
        let stream = stream.expect("接受连接失败");
        thread::spawn(|| handle_client(stream));
    }
}
```

`thread::spawn` 把每个连接的处理交给独立线程。`handle_client` 按值接收 `stream`，闭包因此按移动捕获它，所有权随线程转移（见[线程并发](../03-types-ownership-deep/chapter-04-threads.md)）。现在多个连接可以同时被处理。

## 5. 项目里发生了什么

这个不到 40 行的服务里，核心机制是：

- **`TcpListener::incoming`**：阻塞等待连接，产出 `TcpStream`。
- **`thread::spawn`**：每个连接一个线程，闭包按移动捕获 `stream`、转移其所有权。
- **HTTP 响应格式**：状态行、`Content-Length`、空行、正文，缺一不可。
- **错误处理**：`expect` 用于「这里失败就是环境问题」的场景。

局限也很明确：每个连接一个线程，连接数上千时线程开销和上下文切换成本上升。这正是下一章异步服务的切入点——异步模型用少量线程处理海量连接。

## 6. 延伸方向

练习：解析请求方法（GET/POST）并区分处理；从文件读取响应内容；用线程池（或 `rayon`）限制并发线程数。这些对应你已经学过的模块、I/O 与并发知识。

读完这一页，你完成了同步多线程服务。下一个项目[异步服务](./chapter-03-async-server.md)用 tokio 重写它，感受同步与异步在并发模型上的差异。
