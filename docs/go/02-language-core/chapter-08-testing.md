---
type: tutorial
level: intermediate
---

# 测试：从首个用例到表驱动

读完这一页，你能用 `go test` 跑测试、写表驱动测试与子测试、用 `-cover` 看覆盖率、用 benchmark 测性能。前置知识：完成入门路径，会写函数和错误处理。

## 1. 第一个测试

被测函数 `wordcount.go`（就是入门路径词频统计的函数化）：

```go
package wordcount

import "strings"

func CountWords(text string) map[string]int {
    counts := make(map[string]int)
    for _, word := range strings.Fields(text) {
        counts[word]++
    }
    return counts
}
```

测试文件放在同目录，命名 `wordcount_test.go`——**`_test.go` 后缀是 go test 的识别标志**：

```go
package wordcount

import "testing"

func TestCountWords(t *testing.T) {
    got := CountWords("a b a")
    want := map[string]int{"a": 2, "b": 1}

    if len(got) != len(want) {
        t.Fatalf("CountWords 长度 = %d, want %d", len(got), len(want))
    }
    for k, v := range want {
        if got[k] != v {
            t.Errorf("CountWords()[%q] = %d, want %d", k, got[k], v)
        }
    }
}
```

运行：

```bash
go test ./...
```

```txt
ok  	wordcount	0.291s
```

失败信号：断言不成立时输出 `--- FAIL`，`t.Errorf` 标记失败但继续执行后续断言，`t.Fatalf` 标记失败并立即停止当前测试函数。多个条件相互独立用 `Errorf`，后文依赖前文成立用 `Fatalf`。

## 2. 表驱动测试

真实函数需要多组输入。表驱动把用例写成切片，一个循环跑完：

```go
func TestCountWords(t *testing.T) {
    cases := []struct {
        name string
        text string
        want map[string]int
    }{
        {"单个词", "hello", map[string]int{"hello": 1}},
        {"重复词", "a b a", map[string]int{"a": 2, "b": 1}},
        {"空串", "", map[string]int{}},
    }

    for _, tc := range cases {
        t.Run(tc.name, func(t *testing.T) {
            got := CountWords(tc.text)
            if len(got) != len(tc.want) {
                t.Fatalf("CountWords(%q) 长度 = %d, want %d", tc.text, len(got), len(tc.want))
            }
            for k, v := range tc.want {
                if got[k] != v {
                    t.Errorf("CountWords(%q)[%q] = %d, want %d", tc.text, k, got[k], v)
                }
            }
        })
    }
}
```

`t.Run` 把每个用例变成子测试，用 `go test -v` 逐个查看：

```txt
=== RUN   TestCountWords
=== RUN   TestCountWords/单个词
=== RUN   TestCountWords/重复词
=== RUN   TestCountWords/空串
--- PASS: TestCountWords (0.00s)
    --- PASS: TestCountWords/单个词 (0.00s)
    --- PASS: TestCountWords/重复词 (0.00s)
    --- PASS: TestCountWords/空串 (0.00s)
```

子测试的价值：单个用例失败时输出里能定位到具体名字；`go test -run "TestCountWords/重复词"` 可以只跑一个。

## 3. 覆盖率

`-cover` 输出语句覆盖率：

```bash
go test -cover ./...
```

```txt
ok  	wordcount	0.282s	coverage: 100.0% of statements
```

100% 是因为函数小。覆盖率报告「哪行没执行到」，不报告「断言是否充分」——覆盖 100% 不代表测试写得好，但低于 100% 的未覆盖行值得看一眼：要么补用例，要么确认该分支不可达。

## 4. 基准测试

函数名以 `Benchmark` 开头，参数 `*testing.B`：

```go
func BenchmarkCountWords(b *testing.B) {
    text := "the quick brown fox jumps over the lazy dog"
    for i := 0; i < b.N; i++ {
        CountWords(text)
    }
}
```

运行：

```bash
go test -bench=. -benchmem ./...
```

```txt
BenchmarkCountWords-12    	  5477868	       205.4 ns/op	     144 B/op	       1 allocs/op
```

解读：`-12` 是并行度（CPU 核数）；`5477868` 是执行次数——`b.N` 由测试框架自动调整到足够统计稳定的量级；后面是每次操作的耗时、堆内存分配量和分配次数。基准数字只在本机、本版本有意义，跨机器比较没有价值。

## 5. 测试的惯例清单

| 惯例 | 说明 |
| :-- | :-- |
| 测试文件与源码同目录、同包 | 可以直接访问未导出的函数和字段 |
| 表驱动优先 | 同类逻辑的多个输入输出用一张表表达，加用例就是加一行 |
| 测试名描述行为 | `TestCountWords` 而不是 `Test1` |
| 断言失败给出上下文 | 错误信息带上输入与期望，避免「FAIL: 不等」这种无法排查的输出 |
| 并发代码跑 `-race` | `go test -race ./...`，见[共享变量与 sync 包](./chapter-05-shared-variables-sync.md) |

## 读完本页后

你掌握了 Go 测试的基础工作流。下一步读[标准库实战](./chapter-09-stdlib.md)，把文件、JSON、HTTP、时间这些高频任务过一遍。
