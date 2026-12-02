import { defineConfig } from 'vitepress'
import type { DefaultTheme } from 'vitepress'
import { svgEditorPlugin, svgDiagramMarkdownPlugin } from 'vitepress-plugin-svg-editor'
import { withOpenInEditor } from 'vitepress-plugin-open-in-editor'
import { processData } from '@chunge16/vitepress-blogs-theme/config'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SITE_URL = 'https://thestack.xpro.wang'
const DESCRIPTION_LIMIT = 140
const DOMAIN_LABELS: Record<string, string> = {
  ai: 'AI',
  csharp: 'C#',
  'design-pattern': '设计模式',
  elasticsearch: 'Elasticsearch',
  engineering: '软件工程',
  java: 'Java',
  kafka: 'Kafka',
  mysql: 'MySQL',
  postgresql: 'PostgreSQL',
  python: 'Python',
  rabbitmq: 'RabbitMQ',
  redis: 'Redis',
  rust: 'Rust',
  'reverse-engineering': '逆向工程',
  scenarios: '场景实战',
  spring: 'Spring',
  unity: '游戏开发',
}

function cleanMarkdownInline(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function truncateDescription(value: string): string {
  if (value.length <= DESCRIPTION_LIMIT) return value
  return `${value.slice(0, DESCRIPTION_LIMIT - 1).trimEnd()}…`
}

function deriveDescription(source: string, relativePath: string): string {
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '')
  const lines = body.split(/\r?\n/)
  let fenced = false
  let paragraph = ''
  let title = ''
  let subheading = ''

  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced
      continue
    }
    if (fenced) continue

    if (/^#\s/.test(line) && !title) {
      title = cleanMarkdownInline(line.replace(/^#\s+/, ''))
      continue
    }
    if (/^##\s/.test(line) && !subheading) {
      subheading = cleanMarkdownInline(line.replace(/^##\s+/, ''))
      continue
    }
    if (/^#{1,6}\s/.test(line)) {
      if (paragraph) break
      continue
    }

    const cleaned = cleanMarkdownInline(line.replace(/^\s*>\s?/, ''))
    if (!cleaned || /^---+$|^\*\*\*+$|^___+$|^[-*+]\s|^\d+\.\s|^\|/.test(cleaned)) {
      if (paragraph) break
      continue
    }

    paragraph = paragraph ? `${paragraph} ${cleaned}` : cleaned
  }

  if (paragraph) return paragraph

  const domain = relativePath.split('/')[0]
  const label = DOMAIN_LABELS[domain] ?? domain
  if (title && subheading) {
    return truncateDescription(`${title}：${subheading}，包含相关配置与可执行示例。`)
  }
  if (title) return truncateDescription(`${title}：${label} 专题的参考内容。`)
  return truncateDescription(`${label} 专题内容。`)
}

// 本地搜索索引只收录配置类代码块。java/sql 长清单和 ASCII 流程图占了索引正文的
// 一半以上，却几乎搜不出有用结果；而 yaml/properties/bash 里的标识符正是读者会搜的东西。
const SEARCH_INDEXED_LANGUAGES = new Set([
  'bash', 'conf', 'dockerfile', 'env', 'http', 'ini', 'json', 'properties', 'sh', 'shell', 'yaml', 'yml',
])

async function renderForSearch(source: string, env: any, md: any): Promise<string> {
  const html = await md.render(source, env)
  if (env.frontmatter?.search === false) return ''
  // 代码块的外层是 <div class="language-xxx">…</div>，内部没有嵌套 div
  return html.replace(/<div class="language-([\w+-]+)[^"]*">[\s\S]*?<\/div>/g, (block, lang) =>
    SEARCH_INDEXED_LANGUAGES.has(String(lang).toLowerCase()) ? block : ''
  )
}

export default withOpenInEditor(defineConfig({
  title: 'The Stack',
  description: '面向中文开发者的 Java 后端技术知识库，覆盖核心原理、生产实践与场景方案。',
  lang: 'zh-CN',
  srcExclude: [
    '_snippets/**',
  ],
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['script', { async: '', src: 'https://www.googletagmanager.com/gtag/js?id=G-ZV6SVQFCWW' }],
    ['script', {}, `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', 'G-ZV6SVQFCWW');`],
  ],
  srcDir: './docs',
  outDir: './site',
  sitemap: {
    hostname: SITE_URL,
  },

  async transformPageData(pageData, context) {
    await processData(pageData, context)

    if (pageData.description || pageData.frontmatter.description) return

    try {
      const source = readFileSync(join(context.siteConfig.srcDir, pageData.filePath), 'utf8')
      const description = deriveDescription(source, pageData.filePath)
      return description ? { description } : undefined
    } catch {
      return undefined
    }
  },

  async transformHead({ page, title, description }) {
    // page 是源文件相对路径（如 redis/chapter.md），转成与 sitemap 一致的规范地址
    const route = page.replace(/^\//, '').replace(/\.md$/, '.html')
    const isDirectoryIndex = route === 'index.html' || route.endsWith('/index.html')
    const path = isDirectoryIndex ? route.slice(0, -'index.html'.length) : route
    const url = `${SITE_URL}/${encodeURI(path)}`

    return [
      ['meta', { property: 'og:site_name', content: 'The Stack' }],
      ['meta', { property: 'og:locale', content: 'zh_CN' }],
      ['meta', { property: 'og:type', content: path === '' ? 'website' : 'article' }],
      ['meta', { property: 'og:title', content: title }],
      ['meta', { property: 'og:description', content: description }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:image', content: `${SITE_URL}/og-cover.png` }],
      ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
      ['meta', { name: 'twitter:title', content: title }],
      ['meta', { name: 'twitter:description', content: description }],
      ['link', { rel: 'canonical', href: url }],
    ]
  },

  vite: {
    plugins: [
      tailwindcss(),
      svgEditorPlugin({
        storage: 'vitepress',
      }),
    ],
    optimizeDeps: {
      include: [
        'fastdom',
        'fastdom/extensions/fastdom-promised.js',
        // mermaid 及其依赖：mermaid 现在是按需动态加载的，预打包可避免 dev 首次渲染时的长等待
        '@braintree/sanitize-url',
        'cytoscape',
        'cytoscape-cose-bilkent',
        'dayjs',
        'debug',
      ],
      exclude: [
        '@chunge16/vitepress-blogs-theme',
      ],
    },
    ssr: {
      noExternal: ['@chunge16/vitepress-blogs-theme'],
    },
    resolve: {
      alias: [
        { find: 'dayjs/plugin/advancedFormat.js', replacement: 'dayjs/esm/plugin/advancedFormat' },
        { find: 'dayjs/plugin/customParseFormat.js', replacement: 'dayjs/esm/plugin/customParseFormat' },
        { find: 'dayjs/plugin/isoWeek.js', replacement: 'dayjs/esm/plugin/isoWeek' },
        { find: 'cytoscape/dist/cytoscape.umd.js', replacement: 'cytoscape/dist/cytoscape.esm.js' },
      ],
    },
  },
  markdown: {
    languageAlias: {
      conf: 'ini',
    },
    config(md) {
      // ```mermaid 围栏输出 <Mermaid> 组件标记；组件在 theme 中注册，
      // 内部动态 import('mermaid')，因此 mermaid 不进入全站预加载。
      const renderFence = md.renderer.rules.fence
      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const token = tokens[idx]
        if (token.info.trim() === 'mermaid') {
          return [
            '<Suspense>',
            '<template #default>',
            `<Mermaid id="mermaid-${idx}" class="mermaid" graph="${encodeURIComponent(token.content)}"></Mermaid>`,
            '</template>',
            '<template #fallback>Loading...</template>',
            '</Suspense>',
          ].join('')
        }
        return renderFence(tokens, idx, options, env, self)
      }
      md.use(svgDiagramMarkdownPlugin)
    },
  },
  
  themeConfig: {
    blog: {
      title: 'Blog',
      description: 'The Stack 博客，记录 Java 后端的技术原理与工程实践。',
      defaultAuthor: 'b1tzer',
      defaultCategory: 'Java',
      dateConfig: {
        format: 'yyyy-MM-dd',
      },
    },
    logo: '/logo.svg',
    outline: {
      level: [2, 3],
    },
    
    editLink: {
      text: '在编辑器中打开源文件',
    },
    
    nav: [
      {
        text: '编程语言',
        activeMatch: '^/(java|csharp|python|rust|go)/',
        items: [
          { text: 'Java', link: '/java/' },
          { text: 'C#', link: '/csharp/' },
          { text: 'Python', link: '/python/' },
          { text: 'Go', link: '/go/' },
          { text: 'Rust', link: '/rust/' },
        ],
      },
      { text: 'Spring', link: '/spring/', activeMatch: '^/spring/' },
      {
        text: '数据库',
        activeMatch: '^/(mysql|postgresql|redis|elasticsearch)/',
        items: [
          { text: 'MySQL', link: '/mysql/' },
          { text: 'PostgreSQL', link: '/postgresql/' },
          { text: 'Redis', link: '/redis/' },
          { text: 'Elasticsearch', link: '/elasticsearch/' },
        ],
      },
      {
        text: '消息队列',
        activeMatch: '^/(kafka|rabbitmq)/',
        items: [
          { text: 'Kafka', link: '/kafka/' },
          { text: 'RabbitMQ', link: '/rabbitmq/' },
        ],
      },
      {
        text: '工程',
        activeMatch: '^/(design-pattern|engineering|ai|reverse-engineering)/',
        items: [
          { text: '设计模式', link: '/design-pattern/' },
          { text: '软件工程', link: '/engineering/' },
          { text: 'AI 工程', link: '/ai/' },
          { text: '逆向工程', link: '/reverse-engineering/' },
        ],
      },
      { text: '场景实战', link: '/scenarios/', activeMatch: '^/scenarios/' },
      { text: '游戏开发', link: '/unity/', activeMatch: '^/unity/' },
      {
        text: '博客',
        activeMatch: '^/blog/',
        items: [
          { text: '博客首页', link: '/blog/' },
          { text: '标签', link: '/blog/tags' },
          { text: '归档', link: '/blog/archives' },
        ],
      },
    ],

    sidebar: {
      '/rust/': [
        {
          text: 'Rust 知识库',
          link: '/rust/',
        },
        {
          text: '入门与导览',
          collapsed: true,
          items: [
            { text: '为什么学 Rust', link: '/rust/01-getting-started/chapter-01-why-rust' },
            { text: 'Rust 学习地图', link: '/rust/01-getting-started/chapter-02-learning-map' },
            { text: '安装与配置', link: '/rust/01-getting-started/chapter-03-installation' },
            { text: '第一个项目：猜数字', link: '/rust/01-getting-started/chapter-04-first-project' },
          ],
        },
        {
          text: '语言核心',
          collapsed: true,
          items: [
            { text: '类型与变量', link: '/rust/02-language-core/chapter-01-types' },
            { text: '所有权与移动语义', link: '/rust/02-language-core/chapter-02-ownership' },
            { text: '引用与借用', link: '/rust/02-language-core/chapter-03-borrowing' },
            { text: '结构体、枚举与模式匹配', link: '/rust/02-language-core/chapter-04-struct-enum-match' },
            { text: '泛型与 Trait', link: '/rust/02-language-core/chapter-05-generics-traits' },
            { text: '集合与切片', link: '/rust/02-language-core/chapter-06-collections' },
            { text: '错误处理', link: '/rust/02-language-core/chapter-07-error-handling' },
            { text: '模块、Crate 与可见性', link: '/rust/02-language-core/chapter-08-modules' },
            { text: '闭包与迭代器', link: '/rust/02-language-core/chapter-09-closures-iterators' },
          ],
        },
        {
          text: '类型与所有权深入',
          collapsed: true,
          items: [
            { text: '生命周期', link: '/rust/03-types-ownership-deep/chapter-01-lifetimes' },
            { text: '智能指针与内部可变性', link: '/rust/03-types-ownership-deep/chapter-02-smart-pointers' },
            { text: 'Trait 对象与多态', link: '/rust/03-types-ownership-deep/chapter-03-trait-objects' },
            { text: '线程并发', link: '/rust/03-types-ownership-deep/chapter-04-threads' },
            { text: 'unsafe 与 FFI', link: '/rust/03-types-ownership-deep/chapter-05-unsafe-ffi' },
            { text: '宏', link: '/rust/03-types-ownership-deep/chapter-06-macros' },
          ],
        },
        {
          text: '异步 Rust',
          collapsed: true,
          items: [
            { text: 'Future 与 async/await', link: '/rust/04-async/chapter-01-future-model' },
            { text: '跨 await 的 Send 约束', link: '/rust/04-async/chapter-02-send-across-await' },
            { text: 'Pin 与自引用结构', link: '/rust/04-async/chapter-03-pin' },
            { text: '取消安全', link: '/rust/04-async/chapter-04-cancellation' },
            { text: 'Tokio 运行时', link: '/rust/04-async/chapter-05-tokio' },
            { text: '异步生态实践', link: '/rust/04-async/chapter-06-ecosystem' },
          ],
        },
        {
          text: '工程实践',
          collapsed: true,
          items: [
            { text: '编译为什么慢', link: '/rust/05-engineering/chapter-01-compile-time' },
            { text: '加速编译的可行手段', link: '/rust/05-engineering/chapter-02-speed-up' },
            { text: '管理 target 目录与二进制体积', link: '/rust/05-engineering/chapter-03-disk-usage' },
            { text: '调试 Rust', link: '/rust/05-engineering/chapter-04-debugging' },
            { text: '测试工作流', link: '/rust/05-engineering/chapter-05-testing' },
            { text: '读懂编译器错误', link: '/rust/05-engineering/chapter-06-compiler-errors' },
          ],
        },
        {
          text: '实战项目',
          collapsed: true,
          items: [
            { text: '项目一：命令行搜索工具', link: '/rust/06-projects/chapter-01-cli-tool' },
            { text: '项目二：同步 HTTP 服务', link: '/rust/06-projects/chapter-02-http-server' },
            { text: '项目三：异步 HTTP 服务', link: '/rust/06-projects/chapter-03-async-server' },
          ],
        },
        {
          text: '参考手册',
          collapsed: true,
          items: [
            { text: '标准库类型速查', link: '/rust/reference/std-types' },
            { text: '常见编译错误索引', link: '/rust/reference/compiler-errors' },
            { text: 'Cargo 配置参考', link: '/rust/reference/cargo-config' },
          ],
        },
      ],
      '/go/': [
        {
          text: 'Go 知识库',
          link: '/go/',
        },
        {
          text: '入门路径',
          collapsed: false,
          items: [
            { text: '为什么学 Go', link: '/go/01-getting-started/chapter-01-why-go' },
            { text: '安装与第一个程序', link: '/go/01-getting-started/chapter-02-installation' },
            { text: '语法骨架', link: '/go/01-getting-started/chapter-03-language-basics' },
            { text: '复合类型', link: '/go/01-getting-started/chapter-04-composite-types' },
            { text: '函数与错误处理', link: '/go/01-getting-started/chapter-05-functions-errors' },
            { text: '入门收尾项目：HTTP 状态检查工具', link: '/go/01-getting-started/chapter-06-first-cli' },
          ],
        },
        {
          text: '核心路径',
          collapsed: false,
          items: [
            { text: '方法、接口与类型系统', link: '/go/02-language-core/chapter-01-methods-interfaces' },
            { text: 'slice 与 map 的底层行为', link: '/go/02-language-core/chapter-02-slice-map-internals' },
            { text: '错误处理惯用法', link: '/go/02-language-core/chapter-03-error-handling' },
            { text: 'goroutine 与 channel', link: '/go/02-language-core/chapter-04-goroutines-channels' },
            { text: '共享变量与 sync 包', link: '/go/02-language-core/chapter-05-shared-variables-sync' },
            { text: 'Context：取消、超时与传值', link: '/go/02-language-core/chapter-06-context' },
            { text: '模块与依赖管理', link: '/go/02-language-core/chapter-07-modules' },
            { text: '测试：从首个用例到表驱动', link: '/go/02-language-core/chapter-08-testing' },
            { text: '标准库实战', link: '/go/02-language-core/chapter-09-stdlib' },
          ],
        },
        {
          text: '进阶路径',
          collapsed: true,
          items: [
            { text: 'GMP 调度器', link: '/go/03-advanced/chapter-01-gmp-scheduler' },
            { text: '垃圾回收与内存分配', link: '/go/03-advanced/chapter-02-gc-memory' },
            { text: '内存模型与并发安全', link: '/go/03-advanced/chapter-03-memory-model' },
            { text: '接口与反射的底层实现', link: '/go/03-advanced/chapter-04-interface-reflection' },
            { text: '性能剖析与优化', link: '/go/03-advanced/chapter-05-profiling' },
            { text: '设计哲学与惯用法', link: '/go/03-advanced/chapter-06-design-philosophy' },
          ],
        },
        {
          text: '参考手册',
          collapsed: true,
          items: [
            { text: '常见陷阱速查', link: '/go/reference/common-pitfalls' },
            { text: '工具链速查', link: '/go/reference/toolchain' },
          ],
        },
      ],
      '/scenarios/': [
        {
          text: '场景实战',
          collapsed: true,
          items: [
            { text: '场景首页', link: '/scenarios/' },
          ],
        },
        {
          text: '缓存场景',
          collapsed: true,
          items: [
            { text: '缓存场景首页', link: '/scenarios/01-cache/' },
            { text: '缓存失效：穿透·击穿·雪崩', link: '/scenarios/01-cache/chapter-01-cache-invalidation' },
            { text: '缓存写路径：四种模式与一致性', link: '/scenarios/01-cache/chapter-02-cache-write-patterns' },
            { text: '多级缓存与纵深防御', link: '/scenarios/01-cache/chapter-03-multi-level-defense' },
          ],
        },
        {
          text: '并发控制',
          collapsed: true,
          items: [
            { text: '并发控制首页', link: '/scenarios/02-concurrency/' },
            { text: '分布式锁', link: '/scenarios/02-concurrency/chapter-01-distributed-lock' },
            { text: '限流器', link: '/scenarios/02-concurrency/chapter-02-rate-limiting' },
            { text: '幂等控制', link: '/scenarios/02-concurrency/chapter-03-idempotency' },
            { text: '熔断降级', link: '/scenarios/02-concurrency/chapter-04-circuit-breaker' },
          ],
        },
        {
          text: '消息场景',
          collapsed: true,
          items: [
            { text: '消息场景首页', link: '/scenarios/03-messaging/' },
            { text: '延迟任务', link: '/scenarios/03-messaging/chapter-01-delayed-task' },
            { text: '消息模式综述', link: '/scenarios/03-messaging/chapter-02-messaging-patterns' },
            { text: '消息去重', link: '/scenarios/03-messaging/chapter-03-deduplication' },
            { text: '高可用实战', link: '/scenarios/03-messaging/chapter-04-high-availability' },
            { text: '分布式事务', link: '/scenarios/03-messaging/chapter-05-distributed-transaction' },
            { text: '消息顺序性', link: '/scenarios/03-messaging/chapter-06-message-ordering' },
            { text: '消息可靠性闭环', link: '/scenarios/03-messaging/chapter-07-message-reliability' },
          ],
        },
        {
          text: '数据访问',
          collapsed: true,
          items: [
            { text: '数据访问首页', link: '/scenarios/04-data-access/' },
            { text: '读写分离', link: '/scenarios/04-data-access/chapter-01-read-write-split' },
            { text: '多租户数据隔离', link: '/scenarios/04-data-access/chapter-02-multi-tenant' },
            { text: '分库分表', link: '/scenarios/04-data-access/chapter-03-sharding' },
            { text: '分布式 ID 生成', link: '/scenarios/04-data-access/chapter-04-distributed-id' },
            { text: '应用平滑切换数据库', link: '/scenarios/04-data-access/chapter-05-database-cutover' },
          ],
        },
        {
          text: '综合案例',
          collapsed: true,
          items: [
            { text: '综合案例首页', link: '/scenarios/05-cases/' },
            { text: '库存扣减并发控制', link: '/scenarios/05-cases/chapter-01-inventory-deduction' },
            { text: '排行榜', link: '/scenarios/05-cases/chapter-02-leaderboard' },
            { text: '订单状态流转', link: '/scenarios/05-cases/chapter-03-order-state-machine' },
            { text: '高并发计数', link: '/scenarios/05-cases/chapter-04-counter' },
            { text: '短链系统', link: '/scenarios/05-cases/chapter-05-short-url' },
            { text: '秒杀', link: '/scenarios/05-cases/chapter-06-flash-sale' },
            { text: '分布式定时调度', link: '/scenarios/05-cases/chapter-07-scheduled-task' },
            { text: '支付回调与对账', link: '/scenarios/05-cases/chapter-08-payment-reconciliation' },
          ],
        },
        {
          text: '架构与发布',
          collapsed: true,
          items: [
            { text: '架构与发布首页', link: '/scenarios/06-architecture/' },
            { text: '异地多活与单元化', link: '/scenarios/06-architecture/chapter-01-multi-active' },
            { text: '压测、灰度发布与故障演练', link: '/scenarios/06-architecture/chapter-02-release-validation' },
          ],
        },
      ],
      '/ai/': [
        { text: 'AI 工程知识库', link: '/ai/' },
        {
          text: 'AI 工程',
          collapsed: true,
          items: [
            { text: '导论：什么是 AI Agent，这条路怎么走', link: '/ai/01-导论' },
            { text: 'LLM 接口与提示词工程', link: '/ai/02-LLM接口与提示词工程' },
            { text: 'RAG 架构与工程落地', link: '/ai/03-RAG架构与工程落地' },
            { text: 'Function Calling 与 Agent 范式', link: '/ai/04-FunctionCalling与Agent范式' },
            { text: '框架化开发：Python 三件套', link: '/ai/05-框架化开发-Python三件套' },
            { text: 'MCP 协议与工具生态', link: '/ai/06-MCP协议与工具生态' },
            { text: 'Agent 编排与状态持久化', link: '/ai/07-Agent编排与状态持久化' },
            { text: 'Memory 长期记忆', link: '/ai/08-Memory长期记忆' },
            { text: '评估与可观测性', link: '/ai/09-评估与可观测性' },
            { text: '安全护栏', link: '/ai/10-安全护栏' },
            { text: '端到端实战：从 0 到 1 搭一个生产 Agent', link: '/ai/11-端到端实战' },
          ],
        },
      ],
      '/reverse-engineering/': [
        {
          text: '逆向工程知识库',
          link: '/reverse-engineering/',
        },
        {
          text: '程序运行基础',
          collapsed: true,
          items: [
            { text: 'C/C++ 编译过程与优化', link: '/reverse-engineering/01-program-basics/chapter-01-c-cpp-compilation' },
            { text: '内存模型与函数调用', link: '/reverse-engineering/01-program-basics/chapter-02-memory-function-call' },
          ],
        },
        {
          text: '汇编语言与 CPU 架构',
          collapsed: true,
          items: [
            { text: 'x86 汇编基础', link: '/reverse-engineering/02-assembly/chapter-01-x86-assembly' },
            { text: 'x64 汇编与调用约定', link: '/reverse-engineering/02-assembly/chapter-02-x64-assembly' },
            { text: '常见编译器代码模式', link: '/reverse-engineering/02-assembly/chapter-03-compiler-code-patterns' },
          ],
        },
        {
          text: 'Windows 底层机制',
          collapsed: true,
          items: [
            { text: '进程与线程', link: '/reverse-engineering/03-windows-internals/chapter-01-process-thread' },
            { text: '虚拟内存与内存保护', link: '/reverse-engineering/03-windows-internals/chapter-02-virtual-memory' },
            { text: 'DLL 加载与 Windows API', link: '/reverse-engineering/03-windows-internals/chapter-03-dll-api' },
            { text: 'PEB、TEB 与模块加载', link: '/reverse-engineering/03-windows-internals/chapter-04-peb-teb-loader' },
            { text: '异常处理机制', link: '/reverse-engineering/03-windows-internals/chapter-05-exception-handling' },
          ],
        },
        {
          text: 'PE 文件格式',
          collapsed: true,
          items: [
            { text: 'PE 头部：从 MZ 到节表', link: '/reverse-engineering/04-pe-format/chapter-01-pe-headers' },
            { text: 'RVA 与三类表', link: '/reverse-engineering/04-pe-format/chapter-02-address-and-tables' },
            { text: 'TLS、资源节与 Debug Directory', link: '/reverse-engineering/04-pe-format/chapter-03-tls-resource-debug' },
            { text: 'PE 加载过程', link: '/reverse-engineering/04-pe-format/chapter-04-pe-loading' },
          ],
        },
        {
          text: '静态分析',
          collapsed: true,
          items: [
            { text: '静态分析基础', link: '/reverse-engineering/05-static-analysis/chapter-01-basics' },
            { text: '类型恢复与结构体识别', link: '/reverse-engineering/05-static-analysis/chapter-02-type-recovery' },
            { text: '虚函数表与 RTTI', link: '/reverse-engineering/05-static-analysis/chapter-03-vtable-rtti' },
            { text: 'IDA Pro 静态分析实操', link: '/reverse-engineering/05-static-analysis/chapter-04-ida-pro' },
            { text: 'Ghidra 静态分析与脚本化', link: '/reverse-engineering/05-static-analysis/chapter-05-ghidra' },
          ],
        },
        {
          text: '动态调试',
          collapsed: true,
          items: [
            { text: '调试器的断点与单步机制', link: '/reverse-engineering/06-dynamic-debugging/chapter-01-debugging-basics' },
            { text: 'x64dbg 动态调试实操', link: '/reverse-engineering/06-dynamic-debugging/chapter-02-x64dbg' },
          ],
        },
        {
          text: '加壳与脱壳',
          collapsed: true,
          items: [
            { text: '加壳原理与识别', link: '/reverse-engineering/07-packing/chapter-01-packing-principle' },
            { text: '手动脱壳', link: '/reverse-engineering/07-packing/chapter-02-manual-unpacking' },
            { text: '虚拟化保护与反调试', link: '/reverse-engineering/07-packing/chapter-03-virtualization-anti-debugging' },
          ],
        },
        {
          text: '高级程序逆向',
          collapsed: true,
          items: [
            { text: 'MSVC C++ 逆向', link: '/reverse-engineering/08-advanced-reversing/chapter-01-msvc-cpp' },
            { text: 'Qt 程序分析', link: '/reverse-engineering/08-advanced-reversing/chapter-02-qt-analysis' },
            { text: '网络通信与协议分析', link: '/reverse-engineering/08-advanced-reversing/chapter-03-network-protocol' },
            { text: '授权验证与完整性校验', link: '/reverse-engineering/08-advanced-reversing/chapter-04-license-integrity' },
          ],
        },
        {
          text: '综合逆向实战',
          collapsed: true,
          items: [
            { text: '序列号校验的完整逆向', link: '/reverse-engineering/09-comprehensive-practice/chapter-01-crackme' },
          ],
        },
      ],
      '/design-pattern/': [
        { text: '设计模式知识库', link: '/design-pattern/' },
        {
          text: '入门',
          collapsed: true,
          items: [
            { text: '为什么需要设计模式', link: '/design-pattern/00-intro/chapter-01-why-patterns' },
          ],
        },
        {
          text: '创建型',
          collapsed: true,
          items: [
            { text: '工厂模式', link: '/design-pattern/01-creational/chapter-01-factory' },
            { text: '单例模式', link: '/design-pattern/01-creational/chapter-02-singleton' },
            { text: '建造者模式', link: '/design-pattern/01-creational/chapter-03-builder' },
            { text: '原型模式', link: '/design-pattern/01-creational/chapter-04-prototype' },
            { text: '创建型对比', link: '/design-pattern/01-creational/chapter-05-creational-comparison' },
          ],
        },
        {
          text: '结构型',
          collapsed: true,
          items: [
            { text: '适配器模式', link: '/design-pattern/02-structural/chapter-01-adapter' },
            { text: '装饰器模式', link: '/design-pattern/02-structural/chapter-02-decorator' },
            { text: '代理模式', link: '/design-pattern/02-structural/chapter-03-proxy' },
            { text: '外观模式', link: '/design-pattern/02-structural/chapter-04-facade' },
            { text: '桥接模式', link: '/design-pattern/02-structural/chapter-05-bridge' },
            { text: '组合模式', link: '/design-pattern/02-structural/chapter-06-composite' },
            { text: '享元模式', link: '/design-pattern/02-structural/chapter-07-flyweight' },
            { text: '结构型对比', link: '/design-pattern/02-structural/chapter-08-structural-comparison' },
          ],
        },
        {
          text: '行为型',
          collapsed: true,
          items: [
            { text: '策略模式', link: '/design-pattern/03-behavioral/chapter-01-strategy' },
            { text: '观察者模式', link: '/design-pattern/03-behavioral/chapter-02-observer' },
            { text: '模板方法', link: '/design-pattern/03-behavioral/chapter-03-template-method' },
            { text: '责任链模式', link: '/design-pattern/03-behavioral/chapter-04-chain-of-responsibility' },
            { text: '命令模式', link: '/design-pattern/03-behavioral/chapter-05-command' },
            { text: '状态模式', link: '/design-pattern/03-behavioral/chapter-06-state' },
            { text: '迭代器模式', link: '/design-pattern/03-behavioral/chapter-07-iterator' },
            { text: '中介者模式', link: '/design-pattern/03-behavioral/chapter-08-mediator' },
            { text: '备忘录模式', link: '/design-pattern/03-behavioral/chapter-09-memento' },
            { text: '访问者模式', link: '/design-pattern/03-behavioral/chapter-10-visitor' },
            { text: '行为型对比', link: '/design-pattern/03-behavioral/chapter-11-behavioral-comparison' },
          ],
        },
        {
          text: '实战',
          collapsed: true,
          items: [
            { text: '设计模式入门', link: '/design-pattern/04-practice/chapter-01-getting-started' },
            { text: 'Spring 中的模式', link: '/design-pattern/04-practice/chapter-02-spring-patterns' },
            { text: 'JDK 中的模式', link: '/design-pattern/04-practice/chapter-03-jdk-patterns' },
            { text: '重构到模式', link: '/design-pattern/04-practice/chapter-04-refactoring-to-patterns' },
            { text: '反模式', link: '/design-pattern/04-practice/chapter-05-anti-patterns' },
          ],
        },
        {
          text: '参考手册',
          collapsed: true,
          items: [
            { text: '模式速查表', link: '/design-pattern/reference/pattern-cheatsheet' },
            { text: 'UML 类图速查', link: '/design-pattern/reference/uml-cheatsheet' },
          ],
        },
      ],
      '/elasticsearch/': [
        { text: 'Elasticsearch 知识库', link: '/elasticsearch/' },
        {
          text: '基础入门',
          collapsed: true,
          items: [
            { text: 'ES 引入', link: '/elasticsearch/01-basics/chapter-00-intro' },
            { text: 'ES 概览', link: '/elasticsearch/01-basics/chapter-01-overview' },
            { text: '核心概念', link: '/elasticsearch/01-basics/chapter-03-core-concepts' },
            { text: 'REST API', link: '/elasticsearch/01-basics/chapter-04-rest-api' },
          ],
        },
        {
          text: '索引与映射',
          collapsed: true,
          items: [
            { text: '文档 CRUD', link: '/elasticsearch/02-indexing/chapter-01-document-crud' },
            { text: '映射', link: '/elasticsearch/02-indexing/chapter-02-mapping' },
            { text: '分析器', link: '/elasticsearch/02-indexing/chapter-03-analysis' },
            { text: '中文分词', link: '/elasticsearch/02-indexing/chapter-04-chinese-analysis' },
            { text: '索引管理', link: '/elasticsearch/02-indexing/chapter-05-index-management' },
            { text: '倒排索引', link: '/elasticsearch/02-indexing/chapter-06-inverted-index' },
          ],
        },
        {
          text: '搜索',
          collapsed: true,
          items: [
            { text: 'Query DSL', link: '/elasticsearch/03-search/chapter-01-query-dsl' },
            { text: '全文搜索', link: '/elasticsearch/03-search/chapter-02-full-text-search' },
            { text: '精确查询', link: '/elasticsearch/03-search/chapter-03-term-query' },
            { text: '布尔查询', link: '/elasticsearch/03-search/chapter-04-bool-query' },
            { text: '嵌套查询', link: '/elasticsearch/03-search/chapter-05-joining' },
            { text: '高亮', link: '/elasticsearch/03-search/chapter-06-highlight' },
            { text: '分页', link: '/elasticsearch/03-search/chapter-07-pagination' },
          ],
        },
        {
          text: '聚合',
          collapsed: true,
          items: [
            { text: '指标聚合', link: '/elasticsearch/04-aggregation/chapter-01-metrics-agg' },
            { text: '桶聚合', link: '/elasticsearch/04-aggregation/chapter-02-bucket-agg' },
            { text: '管道聚合', link: '/elasticsearch/04-aggregation/chapter-03-pipeline-agg' },
            { text: '聚合优化', link: '/elasticsearch/04-aggregation/chapter-04-agg-optimization' },
          ],
        },
        {
          text: '分布式原理',
          collapsed: true,
          items: [
            { text: '分布式架构', link: '/elasticsearch/05-distributed-internals/chapter-01-architecture' },
            { text: '分片机制', link: '/elasticsearch/05-distributed-internals/chapter-02-sharding' },
            { text: '副本机制', link: '/elasticsearch/05-distributed-internals/chapter-03-replication' },
            { text: '写入流程', link: '/elasticsearch/05-distributed-internals/chapter-04-write-path' },
            { text: '读取流程', link: '/elasticsearch/05-distributed-internals/chapter-05-read-path' },
            { text: '近实时搜索', link: '/elasticsearch/05-distributed-internals/chapter-06-near-real-time' },
            { text: '数据一致性', link: '/elasticsearch/05-distributed-internals/chapter-07-data-consistency' },
          ],
        },
        {
          text: '数据建模',
          collapsed: true,
          items: [
            { text: '建模原则', link: '/elasticsearch/06-data-modeling/chapter-01-modeling-principles' },
            { text: 'Nested vs Join', link: '/elasticsearch/06-data-modeling/chapter-02-nested-vs-join' },
            { text: '反规范化', link: '/elasticsearch/06-data-modeling/chapter-03-denormalization' },
            { text: '时序数据', link: '/elasticsearch/06-data-modeling/chapter-04-time-series' },
          ],
        },
        {
          text: '运维管理',
          collapsed: true,
          items: [
            { text: '集群管理', link: '/elasticsearch/07-operations/chapter-01-cluster-management' },
            { text: '监控', link: '/elasticsearch/07-operations/chapter-02-monitoring' },
            { text: '备份恢复', link: '/elasticsearch/07-operations/chapter-03-backup-restore' },
            { text: '安全', link: '/elasticsearch/07-operations/chapter-04-security' },
            { text: '版本升级', link: '/elasticsearch/07-operations/chapter-05-upgrade' },
            { text: '常见问题', link: '/elasticsearch/07-operations/chapter-06-troubleshooting' },
          ],
        },
        {
          text: '性能优化',
          collapsed: true,
          items: [
            { text: '索引优化', link: '/elasticsearch/08-performance/chapter-01-index-optimization' },
            { text: '查询优化', link: '/elasticsearch/08-performance/chapter-02-query-optimization' },
            { text: 'JVM 调优', link: '/elasticsearch/08-performance/chapter-03-jvm-tuning' },
            { text: '硬件选型', link: '/elasticsearch/08-performance/chapter-04-hardware' },
          ],
        },
        {
          text: '生态工具',
          collapsed: true,
          items: [
            { text: 'ELK Stack', link: '/elasticsearch/09-ecosystem/chapter-01-elk' },
            { text: 'Beats', link: '/elasticsearch/09-ecosystem/chapter-02-beats' },
            { text: 'APM', link: '/elasticsearch/09-ecosystem/chapter-03-apm' },
            { text: '向量搜索', link: '/elasticsearch/09-ecosystem/chapter-04-vector-search' },
          ],
        },
        {
          text: '实战',
          collapsed: true,
          items: [
            { text: '安装部署与环境配置', link: '/elasticsearch/10-practice/chapter-01-installation' },
            { text: '第一个 ES 应用', link: '/elasticsearch/10-practice/chapter-02-first-app' },
            { text: '首次生产部署', link: '/elasticsearch/10-practice/chapter-03-first-production' },
            { text: 'Spring 集成', link: '/elasticsearch/10-practice/chapter-04-spring-integration' },
          ],
        },
        {
          text: '参考手册',
          collapsed: true,
          items: [
            { text: '参数速查', link: '/elasticsearch/reference/parameters' },
            { text: 'API 速查', link: '/elasticsearch/reference/api' },
          ],
        },
      ],
      '/engineering/': [
        { text: '软件工程知识库', link: '/engineering/' },
        {
          text: '设计原则',
          collapsed: true,
          items: [
            { text: '软件工程概览', link: '/engineering/01-principles/chapter-01-overview' },
            { text: 'SOLID 原则', link: '/engineering/01-principles/chapter-02-solid' },
            { text: '其他原则', link: '/engineering/01-principles/chapter-03-other-principles' },
            { text: '代码坏味道', link: '/engineering/01-principles/chapter-04-code-smells' },
            { text: '重构', link: '/engineering/01-principles/chapter-05-refactoring' },
          ],
        },
        {
          text: '设计模式',
          collapsed: true,
          items: [
            { text: '创建型', link: '/engineering/02-design-patterns/chapter-01-creational' },
            { text: '结构型', link: '/engineering/02-design-patterns/chapter-02-structural' },
            { text: '行为型', link: '/engineering/02-design-patterns/chapter-03-behavioral' },
            { text: '模式实践', link: '/engineering/02-design-patterns/chapter-04-pattern-practice' },
          ],
        },
        {
          text: '架构设计',
          collapsed: true,
          items: [
            { text: '架构风格', link: '/engineering/03-architecture/chapter-01-architecture-styles' },
            { text: '整洁架构', link: '/engineering/03-architecture/chapter-02-clean-architecture' },
            { text: '微服务', link: '/engineering/03-architecture/chapter-03-microservices' },
            { text: '单体架构', link: '/engineering/03-architecture/chapter-04-monolith' },
            { text: '事件驱动', link: '/engineering/03-architecture/chapter-05-event-driven' },
            { text: '架构决策', link: '/engineering/03-architecture/chapter-06-architecture-decision' },
            { text: 'API 设计', link: '/engineering/03-architecture/chapter-07-api-design' },
            { text: '数据建模', link: '/engineering/03-architecture/chapter-08-data-modeling' },
          ],
        },
        {
          text: 'DDD',
          collapsed: true,
          items: [
            { text: 'DDD 概览', link: '/engineering/04-ddd/chapter-01-ddd-overview' },
            { text: '限界上下文', link: '/engineering/04-ddd/chapter-02-bounded-context' },
            { text: '战术设计', link: '/engineering/04-ddd/chapter-03-tactical-design' },
            { text: '领域事件', link: '/engineering/04-ddd/chapter-04-domain-events' },
            { text: 'DDD 实战', link: '/engineering/04-ddd/chapter-05-ddd-practice' },
          ],
        },
        {
          text: '系统设计',
          collapsed: true,
          items: [
            { text: '设计方法论', link: '/engineering/05-system-design/chapter-01-design-methodology' },
            { text: '高并发', link: '/engineering/05-system-design/chapter-02-high-concurrency' },
            { text: '高可用', link: '/engineering/05-system-design/chapter-03-high-availability' },
            { text: '高性能', link: '/engineering/05-system-design/chapter-04-high-performance' },
            { text: '可扩展', link: '/engineering/05-system-design/chapter-05-scalability' },
            { text: '分布式理论', link: '/engineering/05-system-design/chapter-06-distributed-theory' },
          ],
        },
        {
          text: '工程实践',
          collapsed: true,
          items: [
            { text: 'Git 工作流', link: '/engineering/06-engineering-practices/chapter-01-git-workflow' },
            { text: 'Code Review', link: '/engineering/06-engineering-practices/chapter-02-code-review' },
            { text: '测试', link: '/engineering/06-engineering-practices/chapter-03-testing' },
            { text: 'CI/CD', link: '/engineering/06-engineering-practices/chapter-04-cicd' },
            { text: 'DevOps', link: '/engineering/06-engineering-practices/chapter-05-devops' },
            { text: '可观测性', link: '/engineering/06-engineering-practices/chapter-06-observability' },
          ],
        },
        {
          text: '安全',
          collapsed: true,
          items: [
            { text: '安全概览', link: '/engineering/07-security/chapter-01-security-overview' },
            { text: '认证', link: '/engineering/07-security/chapter-02-authentication' },
            { text: '授权', link: '/engineering/07-security/chapter-03-authorization' },
            { text: '常见攻击', link: '/engineering/07-security/chapter-04-common-attacks' },
            { text: '安全实践', link: '/engineering/07-security/chapter-05-security-practice' },
          ],
        },
        {
          text: '项目管理',
          collapsed: true,
          items: [
            { text: '敏捷', link: '/engineering/08-project-management/chapter-01-agile' },
            { text: '需求分析', link: '/engineering/08-project-management/chapter-02-requirements' },
            { text: '估算', link: '/engineering/08-project-management/chapter-03-estimation' },
            { text: '技术债务', link: '/engineering/08-project-management/chapter-04-technical-debt' },
          ],
        },
        {
          text: '参考手册',
          collapsed: true,
          items: [
            { text: '设计原则速查', link: '/engineering/reference/principles' },
            { text: '工具链速查', link: '/engineering/reference/toolchain' },
            { text: 'Code Review 速查', link: '/engineering/reference/code-review-checklist' },
          ],
        },
      ],
      '/java/': [
        {
          text: 'Java 知识库',
          link: '/java/',
        },
        {
          text: 'Java 语言核心',
          collapsed: true,
          items: [
            { text: 'Java 的设计目标与运行链路', link: '/java/01-java-language/chapter-01-why-java' },
            { text: '类型系统', link: '/java/01-java-language/chapter-02-type-system' },
            { text: '对象与值语义', link: '/java/01-java-language/chapter-03-object-values' },
            { text: '面向对象', link: '/java/01-java-language/chapter-04-oop' },
            { text: '泛型', link: '/java/01-java-language/chapter-05-generics' },
            { text: '注解', link: '/java/01-java-language/chapter-06-annotation' },
            { text: 'Lambda 与函数式编程', link: '/java/01-java-language/chapter-07-lambda' },
            { text: '异常与资源管理', link: '/java/01-java-language/chapter-08-exceptions' },
            { text: '标准集合', link: '/java/01-java-language/chapter-09-collections' },
            { text: 'Stream 与 Optional', link: '/java/01-java-language/chapter-10-stream-optional' },
            { text: 'record、sealed 与模式匹配', link: '/java/01-java-language/chapter-11-modern-language-features' },
          ],
        },
        {
          text: 'JVM 运行时',
          collapsed: true,
          items: [
            { text: '字节码、类加载与执行', link: '/java/02-jvm-runtime/chapter-01-bytecode-classloading' },
            { text: 'JVM 运行时数据区与内存结构', link: '/java/02-jvm-runtime/chapter-02-runtime-data-areas' },
            { text: 'HotSpot 对象布局', link: '/java/02-jvm-runtime/chapter-03-object-layout' },
            { text: '垃圾回收', link: '/java/02-jvm-runtime/chapter-04-gc' },
            { text: 'JIT 编译', link: '/java/02-jvm-runtime/chapter-05-jit' },
            { text: '堆外内存', link: '/java/02-jvm-runtime/chapter-06-offheap-memory' },
          ],
        },
        {
          text: 'Java 并发',
          collapsed: true,
          items: [
            {
              text: '基础模型',
              items: [
                { text: '并发的本质', link: '/java/03-java-concurrency/chapter-01-why-concurrency' },
                { text: '线程：Java 的执行单元', link: '/java/03-java-concurrency/chapter-02-thread-model' },
                { text: '线程封闭：ThreadLocal', link: '/java/03-java-concurrency/chapter-03-threadlocal' },
                { text: 'Java 内存模型（JMM）', link: '/java/03-java-concurrency/chapter-04-jmm' },
              ],
            },
            {
              text: '同步机制',
              items: [
                { text: 'volatile', link: '/java/03-java-concurrency/chapter-05-volatile' },
                { text: 'synchronized', link: '/java/03-java-concurrency/chapter-06-synchronized' },
                { text: 'CAS 与原子类', link: '/java/03-java-concurrency/chapter-07-cas-atomic' },
                { text: 'LockSupport 与 AQS', link: '/java/03-java-concurrency/chapter-08-locksupport-aqs' },
                { text: 'Condition 与 AQS 同步工具', link: '/java/03-java-concurrency/chapter-09-condition-lock-tools' },
              ],
            },
            {
              text: '并发工具',
              items: [
                { text: '并发集合', link: '/java/03-java-concurrency/chapter-10-concurrent-collections' },
                { text: '线程池', link: '/java/03-java-concurrency/chapter-11-thread-pool' },
                { text: '异步编程', link: '/java/03-java-concurrency/chapter-12-async-model' },
                { text: '虚拟线程模型与 Pinning', link: '/java/03-java-concurrency/chapter-13-virtual-thread' },
                { text: '迁移、适用边界与结构化并发', link: '/java/03-java-concurrency/chapter-14-virtual-thread-migration' },
              ],
            },
          ],
        },
        {
          text: '网络与通信',
          collapsed: true,
          items: [
            {
              text: '协议基础',
              items: [
                { text: '网络通信基础', link: '/java/04-java-network/chapter-01-network-basics' },
                { text: 'TCP/IP', link: '/java/04-java-network/chapter-02-tcp-ip' },
                { text: 'TCP/IP：性能参数与 Java 实践', link: '/java/04-java-network/chapter-03-tcp-performance-java' },
                { text: 'HTTP、Java 客户端与 TLS/HTTPS', link: '/java/04-java-network/chapter-07-http' },
              ],
            },
            {
              text: 'Java I/O 与框架',
              items: [
                { text: 'Socket 编程', link: '/java/04-java-network/chapter-04-socket' },
                { text: 'Java NIO', link: '/java/04-java-network/chapter-05-nio' },
                { text: 'Netty', link: '/java/04-java-network/chapter-06-netty' },
              ],
            },
            {
              text: 'Web、RPC 与长连接',
              items: [
                { text: 'Servlet 与 Tomcat 请求链', link: '/java/04-java-network/chapter-08-servlet-tomcat-request-chain' },
                { text: 'RPC 与微服务', link: '/java/04-java-network/chapter-09-rpc' },
                { text: '长连接协议与保活', link: '/java/04-java-network/chapter-10-long-connection-protocols' },
                { text: 'IM 系统设计', link: '/java/04-java-network/chapter-11-im-system-design' },
                { text: '高并发网络优化', link: '/java/04-java-network/chapter-12-network-optimization' },
              ],
            },
          ],
        },
        {
          text: '数据访问与持久化',
          collapsed: true,
          items: [
            {
              text: '概念与接口',
              items: [
                { text: '持久化思想', link: '/java/05-java-data-access/chapter-01-persistence-thought' },
                { text: 'JDBC', link: '/java/05-java-data-access/chapter-02-jdbc' },
                { text: 'JDBC：性能瓶颈与连接池', link: '/java/05-java-data-access/chapter-03-jdbc-performance-pool' },
              ],
            },
            {
              text: '映射框架',
              items: [
                { text: 'MyBatis', link: '/java/05-java-data-access/chapter-04-mybatis' },
                { text: 'MyBatis：插件与动态 SQL', link: '/java/05-java-data-access/chapter-05-mybatis-plugins-dynamic-sql' },
                { text: 'ORM 深入', link: '/java/05-java-data-access/chapter-06-orm-deep' },
                { text: 'ORM：对象关系映射策略', link: '/java/05-java-data-access/chapter-07-orm-mapping-strategies' },
              ],
            },
            {
              text: '性能与连接池',
              items: [
                { text: '性能优化', link: '/java/05-java-data-access/chapter-08-performance' },
                { text: 'Druid 连接池', link: '/java/05-java-data-access/chapter-09-druid' },
              ],
            },
          ],
        },
        {
          text: '诊断与案例',
          collapsed: true,
          items: [
            { text: '诊断总览', link: '/java/06-diagnostics/' },
            {
              text: 'JVM',
              items: [
                { text: 'JVM 线上诊断', link: '/java/06-diagnostics/01-jvm/chapter-01-jvm-diagnostics' },
                { text: 'CPU 与内存泄漏案例', link: '/java/06-diagnostics/01-jvm/chapter-02-cases-cpu-memory' },
                { text: 'GC、资源与综合诊断案例', link: '/java/06-diagnostics/01-jvm/chapter-03-cases-gc-resources' },
                { text: 'GC 延迟与分配异常案例', link: '/java/06-diagnostics/01-jvm/chapter-04-cases-gc-latency' },
                { text: 'TCP 层与堆外内存案例', link: '/java/06-diagnostics/01-jvm/chapter-05-cases-offheap-network' },
              ]
            },
            {
              text: '并发',
              items: [
                { text: '并发问题诊断', link: '/java/06-diagnostics/02-concurrency/chapter-01-concurrency-diagnostics' },
                { text: '并发性能优化', link: '/java/06-diagnostics/02-concurrency/chapter-02-concurrency-optimization' },
                { text: '锁与执行模型案例', link: '/java/06-diagnostics/02-concurrency/chapter-03-cases-lock-execution' },
                { text: '并发案例：可变键与 pinning', link: '/java/06-diagnostics/02-concurrency/chapter-04-cases-mutable-key-pin' },
                { text: '异步任务与下游超时案例', link: '/java/06-diagnostics/02-concurrency/chapter-05-cases-async-timeout' },
              ]
            },
            {
              text: '网络',
              items: [
                { text: '网络性能分析与故障排查', link: '/java/06-diagnostics/03-network/chapter-01-network-diagnostics' },
                { text: '连接失败与建立缓慢案例', link: '/java/06-diagnostics/03-network/chapter-02-cases-connection-failures' },
                { text: '请求超时与延迟案例', link: '/java/06-diagnostics/03-network/chapter-03-cases-timeout-latency' },
                { text: '连接泄漏与状态异常案例', link: '/java/06-diagnostics/03-network/chapter-04-cases-connection-leaks' },
              ]
            },
            {
              text: '数据访问',
              items: [
                { text: '数据访问诊断总览', link: '/java/06-diagnostics/04-data-access/' },
                { text: '连接池耗尽案例', link: '/java/06-diagnostics/04-data-access/chapter-01-cases-connection-pool-exhaustion' },
                { text: '慢 SQL 案例', link: '/java/06-diagnostics/04-data-access/chapter-02-cases-slow-sql' },
              ]
            },
          ],
        },
      ],
      '/csharp/': [
        {
          text: 'C# 知识库',
          link: '/csharp/',
        },
        {
          text: 'C# 语言',
          collapsed: true,
          items: [
            { text: 'C# 与 .NET 的设计目标与运行链路', link: '/csharp/01-csharp-language/chapter-01-why-csharp' },
            { text: '类型系统', link: '/csharp/01-csharp-language/chapter-02-type-system' },
            { text: '对象与值语义', link: '/csharp/01-csharp-language/chapter-03-object-values' },
            { text: '面向对象', link: '/csharp/01-csharp-language/chapter-04-oop' },
            { text: '泛型', link: '/csharp/01-csharp-language/chapter-05-generics' },
            { text: '特性', link: '/csharp/01-csharp-language/chapter-06-attributes' },
            { text: '委托与 Lambda', link: '/csharp/01-csharp-language/chapter-07-delegates-lambda' },
            { text: '异常与资源管理', link: '/csharp/01-csharp-language/chapter-08-exceptions' },
            { text: '集合与 LINQ', link: '/csharp/01-csharp-language/chapter-09-collections-linq' },
            { text: '现代语言特性', link: '/csharp/01-csharp-language/chapter-10-modern-language-features' },
            { text: '序列化', link: '/csharp/01-csharp-language/chapter-11-serialization' },
            { text: '反射与元数据', link: '/csharp/01-csharp-language/chapter-12-reflection' },
            { text: '表达式树与 IQueryable', link: '/csharp/01-csharp-language/chapter-13-expression-trees' },
          ],
        },
        {
          text: '.NET 运行时',
          collapsed: true,
          items: [
            { text: '编译与 CLR', link: '/csharp/02-dotnet-runtime/chapter-01-compilation-clr' },
            { text: '类型布局与内存', link: '/csharp/02-dotnet-runtime/chapter-02-type-layout-memory' },
            { text: '垃圾回收', link: '/csharp/02-dotnet-runtime/chapter-03-gc' },
            { text: 'JIT 与 AOT', link: '/csharp/02-dotnet-runtime/chapter-04-jit-aot' },
            { text: '非托管互操作', link: '/csharp/02-dotnet-runtime/chapter-05-unmanaged-interop' },
          ],
        },
        {
          text: '并发与异步',
          collapsed: true,
          items: [
            { text: '为什么需要异步', link: '/csharp/03-csharp-concurrency/chapter-01-why-async' },
            { text: 'Task 与 async/await', link: '/csharp/03-csharp-concurrency/chapter-02-task-async-await' },
            { text: '取消', link: '/csharp/03-csharp-concurrency/chapter-03-cancellation' },
            { text: '线程与同步', link: '/csharp/03-csharp-concurrency/chapter-04-threading-synchronization' },
            { text: '并行与 PLINQ', link: '/csharp/03-csharp-concurrency/chapter-05-parallel-linq' },
            { text: '常见并发缺陷', link: '/csharp/03-csharp-concurrency/chapter-06-concurrency-pitfalls' },
            { text: '内存模型与 volatile', link: '/csharp/03-csharp-concurrency/chapter-07-memory-model' },
            { text: 'lock 与 Monitor', link: '/csharp/03-csharp-concurrency/chapter-08-lock-monitor' },
            { text: '无锁编程', link: '/csharp/03-csharp-concurrency/chapter-09-interlocked-lockfree' },
            { text: '并发集合', link: '/csharp/03-csharp-concurrency/chapter-10-concurrent-collections' },
            { text: '线程池', link: '/csharp/03-csharp-concurrency/chapter-11-thread-pool' },
            { text: '异步流与 Channels', link: '/csharp/03-csharp-concurrency/chapter-12-async-streams-channels' },
          ],
        },
        {
          text: 'ASP.NET Core',
          collapsed: true,
          items: [
            { text: '为什么用 ASP.NET Core', link: '/csharp/04-aspnet-core/chapter-01-why-aspnet-core' },
            { text: 'Minimal API', link: '/csharp/04-aspnet-core/chapter-02-minimal-api' },
            { text: '路由与 MVC', link: '/csharp/04-aspnet-core/chapter-03-mvc-routing' },
            { text: '中间件管道', link: '/csharp/04-aspnet-core/chapter-04-middleware-pipeline' },
            { text: '依赖注入', link: '/csharp/04-aspnet-core/chapter-05-dependency-injection' },
            { text: '配置与日志', link: '/csharp/04-aspnet-core/chapter-06-configuration-logging' },
          ],
        },
        {
          text: '网络',
          collapsed: true,
          items: [
            { text: 'HttpClient 与 HttpClientFactory', link: '/csharp/05-network/chapter-01-http-client' },
            { text: 'Socket 与 TCP', link: '/csharp/05-network/chapter-02-socket-tcp' },
            { text: 'gRPC', link: '/csharp/05-network/chapter-03-grpc' },
            { text: 'SignalR', link: '/csharp/05-network/chapter-04-signalr' },
          ],
        },
        {
          text: '数据访问',
          collapsed: true,
          items: [
            { text: '持久化思想', link: '/csharp/06-data-access/chapter-01-persistence-thought' },
            { text: 'EF Core', link: '/csharp/06-data-access/chapter-02-ef-core' },
            { text: '查询与调优', link: '/csharp/06-data-access/chapter-03-query-tuning' },
            { text: '迁移', link: '/csharp/06-data-access/chapter-04-migrations' },
            { text: '测试', link: '/csharp/06-data-access/chapter-05-testing' },
            { text: 'ADO.NET 与连接池', link: '/csharp/06-data-access/chapter-06-adonet' },
            { text: 'Dapper', link: '/csharp/06-data-access/chapter-07-dapper' },
            { text: '事务与隔离级别', link: '/csharp/06-data-access/chapter-08-transactions-isolation' },
            { text: '索引与执行计划', link: '/csharp/06-data-access/chapter-09-indexes-execution' },
          ],
        },
        {
          text: '诊断与案例',
          collapsed: true,
          items: [
            { text: '诊断总览', link: '/csharp/07-diagnostics/' },
            {
              text: '内存',
              items: [
                { text: '内存诊断', link: '/csharp/07-diagnostics/01-memory/chapter-01-memory-diagnostics' },
                { text: '缓存无界增长 OOM 案例', link: '/csharp/07-diagnostics/01-memory/chapter-02-oom-case' },
              ],
            },
            {
              text: '并发',
              items: [
                { text: '并发诊断', link: '/csharp/07-diagnostics/02-concurrency/chapter-01-concurrency-diagnostics' },
                { text: '线程池饥饿案例', link: '/csharp/07-diagnostics/02-concurrency/chapter-02-threadpool-starvation-case' },
              ],
            },
            {
              text: '性能',
              items: [
                { text: 'CPU 与性能诊断', link: '/csharp/07-diagnostics/03-performance/chapter-01-cpu-performance' },
                { text: 'CPU 热点案例', link: '/csharp/07-diagnostics/03-performance/chapter-02-cpu-hotspot-case' },
              ],
            },
          ],
        },
      ],
      '/python/': [
        {
          text: 'Python 知识库',
          link: '/python/',
        },
        {
          text: '语言核心',
          collapsed: true,
          items: [
            { text: '环境准备：安装与版本管理', link: '/python/01-python-language/chapter-00-getting-started' },
            { text: '值、变量与类型', link: '/python/01-python-language/chapter-01-values-and-variables' },
            { text: '条件与循环', link: '/python/01-python-language/chapter-02-control-flow' },
            { text: '容器与可变性', link: '/python/01-python-language/chapter-03-collections' },
            { text: '函数、作用域与模块', link: '/python/01-python-language/chapter-04-functions' },
            { text: '异常与资源管理', link: '/python/01-python-language/chapter-05-exceptions-and-io' },
            { text: '类、对象与特殊方法', link: '/python/01-python-language/chapter-06-classes' },
            { text: '引用与对象模型', link: '/python/01-python-language/chapter-07-references-and-objects' },
            { text: '迭代协议与 Pythonic 写法', link: '/python/01-python-language/chapter-08-pythonic' },
            { text: '并发模型与 GIL', link: '/python/01-python-language/chapter-09-concurrency' },
            { text: '标准库速查', link: '/python/01-python-language/chapter-10-standard-library' },
            { text: 'asyncio、协程与事件循环', link: '/python/01-python-language/chapter-11-asyncio' },
          ],
        },
        {
          text: '工程化',
          collapsed: true,
          items: [
            { text: '依赖管理与测试', link: '/python/02-python-engineering/chapter-01-project-and-testing' },
          ],
        },
        {
          text: '网络编程',
          collapsed: true,
          items: [
            { text: 'HTTP 客户端与网络编程', link: '/python/03-python-network/chapter-01-http-client' },
            { text: 'socket 与 TCP 底层', link: '/python/03-python-network/chapter-02-socket-tcp' },
            { text: 'asyncio 网络原语', link: '/python/03-python-network/chapter-03-asyncio-network' },
            { text: 'HTTP 客户端进阶', link: '/python/03-python-network/chapter-04-http-advanced' },
            { text: 'SSE 与 WebSocket', link: '/python/03-python-network/chapter-05-sse-websocket' },
            { text: '网络 IO 的生产实践', link: '/python/03-python-network/chapter-06-production-practices' },
          ],
        },
        {
          text: 'FastAPI',
          collapsed: true,
          items: [
            { text: 'FastAPI 后端开发', link: '/python/04-fastapi/chapter-01-fastapi-core' },
            { text: '认证与鉴权', link: '/python/04-fastapi/chapter-02-auth' },
          ],
        },
        {
          text: '数据访问',
          collapsed: true,
          items: [
            { text: 'SQLAlchemy 与 asyncpg', link: '/python/05-data-access/chapter-01-sqlalchemy' },
          ],
        },
        {
          text: '生产',
          collapsed: true,
          items: [
            { text: '部署：从开发到生产', link: '/python/06-production/chapter-01-deployment' },
            { text: '生产诊断', link: '/python/06-production/chapter-02-diagnostics' },
          ],
        },
        {
          text: 'CPython 运行时',
          collapsed: true,
          items: [
            { text: '执行模型：从源码到字节码', link: '/python/07-cpython-runtime/chapter-01-execution-model' },
            { text: '对象的内存真相', link: '/python/07-cpython-runtime/chapter-02-object-layout' },
            { text: '引用计数与垃圾回收', link: '/python/07-cpython-runtime/chapter-03-reference-counting-gc' },
            { text: 'GIL 的内部实现', link: '/python/07-cpython-runtime/chapter-04-gil-internals' },
            { text: '为什么 Python 慢，如何变快', link: '/python/07-cpython-runtime/chapter-05-performance' },
            { text: '内存分配器 pymalloc', link: '/python/07-cpython-runtime/chapter-06-pymalloc' },
          ],
        },
      ],
      '/kafka/': [
        { text: 'Kafka 知识库', link: '/kafka/' },
        {
          text: '入门',
          collapsed: true,
          items: [
            { text: 'Kafka 是什么', link: '/kafka/01-intro/chapter-01-what-is-kafka' },
            { text: '学习路径', link: '/kafka/01-intro/chapter-02-learning-path' },
            { text: '消息队列选型', link: '/kafka/01-intro/chapter-03-mq-comparison' },
          ],
        },
        {
          text: '核心概念',
          collapsed: true,
          items: [
            { text: '分区与 Offset', link: '/kafka/02-core/chapter-01-partition-and-offset' },
            { text: '生产者内部机制', link: '/kafka/02-core/chapter-02-producer-internals' },
            { text: '消费者组', link: '/kafka/02-core/chapter-03-consumer-group' },
            { text: '副本与 ISR', link: '/kafka/02-core/chapter-04-replication-and-isr' },
            { text: 'ACK 与幂等', link: '/kafka/02-core/chapter-05-ack-and-idempotence' },
            { text: 'Schema 与序列化', link: '/kafka/02-core/chapter-06-schema-and-serialization' },
            { text: '数据保留', link: '/kafka/02-core/chapter-07-data-retention' },
            { text: 'Controller 与 KRaft', link: '/kafka/02-core/chapter-08-controller-and-kraft' },
          ],
        },
        {
          text: '可靠性',
          collapsed: true,
          items: [
            { text: '消息丢失排查', link: '/kafka/03-reliability/chapter-01-message-loss' },
            { text: '消息去重', link: '/kafka/03-reliability/chapter-02-message-dedup' },
            { text: '消息顺序', link: '/kafka/03-reliability/chapter-03-message-ordering' },
            { text: 'Exactly Once', link: '/kafka/03-reliability/chapter-04-exactly-once' },
          ],
        },
        {
          text: '性能',
          collapsed: true,
          items: [
            { text: '为什么 Kafka 这么快', link: '/kafka/04-performance/chapter-01-why-kafka-is-fast' },
            { text: '吞吐调优', link: '/kafka/04-performance/chapter-02-throughput-tuning' },
            { text: '分区数选择', link: '/kafka/04-performance/chapter-03-partition-sizing' },
            { text: '压缩权衡', link: '/kafka/04-performance/chapter-04-compression-tradeoff' },
          ],
        },
        {
          text: '排查',
          collapsed: true,
          items: [
            { text: '消费者 Lag 过大', link: '/kafka/05-troubleshooting/chapter-01-consumer-lag' },
            { text: 'ISR 频繁收缩', link: '/kafka/05-troubleshooting/chapter-02-isr-shrink' },
            { text: '消息丢失排查', link: '/kafka/05-troubleshooting/chapter-03-message-loss-debug' },
            { text: '高延迟排查', link: '/kafka/05-troubleshooting/chapter-04-high-latency' },
            { text: '磁盘空间不足', link: '/kafka/05-troubleshooting/chapter-05-disk-space' },
            { text: 'Broker 故障', link: '/kafka/05-troubleshooting/chapter-06-broker-failure' },
          ],
        },
        {
          text: '运维',
          collapsed: true,
          items: [
            { text: '监控体系', link: '/kafka/06-operations/chapter-01-monitoring' },
            { text: '集群管理', link: '/kafka/06-operations/chapter-02-cluster-management' },
            { text: '安全配置', link: '/kafka/06-operations/chapter-03-security' },
          ],
        },
        {
          text: '多集群与容灾',
          collapsed: true,
          items: [
            { text: '多集群拓扑', link: '/kafka/07-multi-cluster/chapter-01-scenarios' },
            { text: 'MirrorMaker 2', link: '/kafka/07-multi-cluster/chapter-02-mirrormaker2' },
            { text: 'Offset 翻译与切换', link: '/kafka/07-multi-cluster/chapter-03-offset-translation' },
            { text: '灾备演练', link: '/kafka/07-multi-cluster/chapter-04-dr-drill' },
          ],
        },
        {
          text: 'Kafka Streams',
          collapsed: true,
          items: [
            { text: 'Streams 概览', link: '/kafka/08-streams/chapter-01-streams-basics' },
            { text: '流操作', link: '/kafka/08-streams/chapter-02-stream-operations' },
            { text: '窗口', link: '/kafka/08-streams/chapter-03-windowing' },
            { text: '状态存储', link: '/kafka/08-streams/chapter-04-state-store' },
            { text: 'Streams Exactly Once', link: '/kafka/08-streams/chapter-05-exactly-once-streams' },
          ],
        },
        {
          text: 'Kafka Connect',
          collapsed: true,
          items: [
            { text: 'Connect 基础', link: '/kafka/09-connect/chapter-01-connect-basics' },
            { text: '配置与转换', link: '/kafka/09-connect/chapter-02-connect-config' },
            { text: '常用连接器', link: '/kafka/09-connect/chapter-03-connect-plugins' },
            { text: 'Connect 监控', link: '/kafka/09-connect/chapter-04-connect-monitoring' },
          ],
        },
        {
          text: '实践',
          collapsed: true,
          items: [
            { text: '第一个应用', link: '/kafka/10-practice/chapter-01-first-app' },
            { text: 'AdminClient', link: '/kafka/10-practice/chapter-02-admin-client' },
            { text: '常见模式', link: '/kafka/10-practice/chapter-03-common-patterns' },
            { text: 'Spring Kafka 入口', link: '/kafka/10-practice/chapter-04-spring-kafka' },
          ],
        },
        {
          text: '参考',
          collapsed: true,
          items: [
            { text: 'RecordBatch 格式', link: '/kafka/reference/chapter-01-record-batch-format' },
            { text: '日志分段与索引', link: '/kafka/reference/chapter-02-log-segment' },
            { text: '参数速查', link: '/kafka/reference/parameters' },
            { text: '命令速查', link: '/kafka/reference/commands' },
          ],
        },
      ],
      '/rabbitmq/': [
        { text: 'RabbitMQ 知识库', link: '/rabbitmq/' },
        {
          text: '基础入门',
          collapsed: true,
          items: [
            { text: 'RabbitMQ 概览', link: '/rabbitmq/01-basics/chapter-01-overview' },
            { text: '整体架构', link: '/rabbitmq/01-basics/chapter-02-architecture' },
            { text: 'AMQP 协议', link: '/rabbitmq/01-basics/chapter-03-amqp-protocol' },
            { text: '安装部署', link: '/rabbitmq/01-basics/chapter-04-install-config' },
            { text: '消息队列选型', link: '/rabbitmq/01-basics/chapter-05-mq-comparison' },
          ],
        },
        {
          text: 'Exchange',
          collapsed: true,
          items: [
            { text: 'Exchange 基础', link: '/rabbitmq/02-exchange/chapter-01-exchange-basics' },
            { text: 'Direct Exchange', link: '/rabbitmq/02-exchange/chapter-02-direct-exchange' },
            { text: 'Topic Exchange', link: '/rabbitmq/02-exchange/chapter-03-topic-exchange' },
            { text: 'Fanout Exchange', link: '/rabbitmq/02-exchange/chapter-04-fanout-exchange' },
            { text: 'Headers Exchange', link: '/rabbitmq/02-exchange/chapter-05-headers-exchange' },
            { text: 'Alternate Exchange', link: '/rabbitmq/02-exchange/chapter-06-alternate-exchange' },
          ],
        },
        {
          text: 'Queue',
          collapsed: true,
          items: [
            { text: 'Queue 基础', link: '/rabbitmq/03-queue/chapter-01-queue-basics' },
            { text: 'Classic Queue', link: '/rabbitmq/03-queue/chapter-02-classic-queue' },
            { text: 'Quorum Queue', link: '/rabbitmq/03-queue/chapter-03-quorum-queue' },
            { text: 'Stream Queue', link: '/rabbitmq/03-queue/chapter-04-stream-queue' },
            { text: '队列参数', link: '/rabbitmq/03-queue/chapter-05-queue-arguments' },
            { text: '死信队列', link: '/rabbitmq/03-queue/chapter-06-dead-letter' },
          ],
        },
        {
          text: '生产者',
          collapsed: true,
          items: [
            { text: '生产者基础', link: '/rabbitmq/04-producer/chapter-01-producer-basics' },
            { text: 'Publisher Confirm', link: '/rabbitmq/04-producer/chapter-02-publisher-confirm' },
            { text: 'Mandatory 与 Return', link: '/rabbitmq/04-producer/chapter-03-mandatory-return' },
            { text: '批量发送', link: '/rabbitmq/04-producer/chapter-04-batch-send' },
          ],
        },
        {
          text: '消费者',
          collapsed: true,
          items: [
            { text: '消费者基础', link: '/rabbitmq/05-consumer/chapter-01-consumer-basics' },
            { text: 'ACK 机制', link: '/rabbitmq/05-consumer/chapter-02-ack-mechanism' },
            { text: 'Prefetch 与背压', link: '/rabbitmq/05-consumer/chapter-03-prefetch' },
            { text: '消息 TTL', link: '/rabbitmq/05-consumer/chapter-04-message-ttl' },
            { text: '优先级队列', link: '/rabbitmq/05-consumer/chapter-05-priority-queue' },
          ],
        },
        {
          text: '集群',
          collapsed: true,
          items: [
            { text: '集群基础', link: '/rabbitmq/07-clustering/chapter-01-cluster-basics' },
            { text: '镜像队列', link: '/rabbitmq/07-clustering/chapter-02-mirrored-queue' },
            { text: 'Quorum 与 Raft', link: '/rabbitmq/07-clustering/chapter-03-quorum-raft' },
            { text: '网络分区', link: '/rabbitmq/07-clustering/chapter-04-network-partition' },
            { text: 'Federation 与 Shovel', link: '/rabbitmq/07-clustering/chapter-05-federation' },
          ],
        },
        {
          text: '运维管理',
          collapsed: true,
          items: [
            { text: '管理与监控', link: '/rabbitmq/08-operations/chapter-01-management' },
            { text: '安全配置', link: '/rabbitmq/08-operations/chapter-02-security' },
            { text: '常见问题', link: '/rabbitmq/08-operations/chapter-03-troubleshooting' },
            { text: '性能调优', link: '/rabbitmq/08-operations/chapter-04-performance-tuning' },
          ],
        },
        {
          text: 'Spring 集成',
          collapsed: true,
          items: [
            { text: 'Spring AMQP 集成', link: '/spring/07-async-and-messaging/chapter-04-messaging#rabbitmq-integration' },
          ],
        },
        {
          text: '实战',
          collapsed: true,
          items: [
            { text: '安装部署与环境配置', link: '/rabbitmq/10-practice/chapter-01-installation' },
            { text: '第一个 RabbitMQ 应用', link: '/rabbitmq/10-practice/chapter-02-first-app' },
            { text: '首次生产部署', link: '/rabbitmq/10-practice/chapter-03-first-production' },
            { text: '事件驱动架构', link: '/rabbitmq/10-practice/chapter-04-event-driven' },
            { text: '可靠性模式', link: '/rabbitmq/10-practice/chapter-05-reliability-patterns' },
            { text: '性能基准', link: '/rabbitmq/10-practice/chapter-06-performance-benchmark' },
          ],
        },
        {
          text: '参考手册',
          collapsed: true,
          items: [
            { text: '参数速查', link: '/rabbitmq/reference/parameters' },
            { text: '命令速查', link: '/rabbitmq/reference/commands' },
          ],
        },
      ],
      '/mysql/': [
        {
          text: '阅读地图',
          collapsed: false,
          items: [
            { text: 'MySQL 专项首页', link: '/mysql/' },
          ],
        },
        {
          text: '基础与架构',
          collapsed: true,
          items: [
            { text: 'MySQL 概览', link: '/mysql/01-basics/chapter-01-overview' },
            { text: '整体架构', link: '/mysql/01-basics/chapter-02-architecture' },
          ],
        },
        {
          text: '存储与日志',
          collapsed: true,
          items: [
            { text: '数据页与行格式', link: '/mysql/02-storage-and-logging/chapter-01-data-page' },
            { text: 'Buffer Pool', link: '/mysql/02-storage-and-logging/chapter-02-buffer-pool' },
            { text: '表空间', link: '/mysql/02-storage-and-logging/chapter-03-tablespace' },
            { text: 'Redo Log', link: '/mysql/02-storage-and-logging/chapter-04-redo-log' },
            { text: 'Undo Log', link: '/mysql/02-storage-and-logging/chapter-05-undo-log' },
            { text: 'Binlog', link: '/mysql/02-storage-and-logging/chapter-06-binlog' },
          ],
        },
        {
          text: '索引',
          collapsed: true,
          items: [
            { text: 'B+ 树索引', link: '/mysql/03-index/chapter-01-btree-index' },
            { text: '索引设计', link: '/mysql/03-index/chapter-02-index-design' },
            { text: '索引失效', link: '/mysql/03-index/chapter-03-index-usage' },
            { text: '索引优化与治理', link: '/mysql/03-index/chapter-04-index-optimization' },
            { text: '全文索引', link: '/mysql/03-index/chapter-05-fulltext-index' },
          ],
        },
        {
          text: '查询优化',
          collapsed: true,
          items: [
            { text: '查询执行流程与 EXPLAIN', link: '/mysql/04-query-optimization/chapter-01-execution-plan' },
            { text: 'SQL 优化技巧', link: '/mysql/04-query-optimization/chapter-02-sql-optimization' },
            { text: '连接优化', link: '/mysql/04-query-optimization/chapter-03-join-optimization' },
            { text: '子查询优化', link: '/mysql/04-query-optimization/chapter-04-subquery-optimization' },
          ],
        },
        {
          text: '事务与锁',
          collapsed: true,
          items: [
            { text: '事务与锁：综览', link: '/mysql/05-transaction-lock/chapter-01-overview' },
            { text: '事务与 MVCC', link: '/mysql/05-transaction-lock/chapter-02-transaction' },
            { text: '锁机制', link: '/mysql/05-transaction-lock/chapter-03-lock' },
            { text: '死锁', link: '/mysql/05-transaction-lock/chapter-04-deadlock' },
            { text: '锁选型：悲观锁 vs 乐观锁', link: '/mysql/05-transaction-lock/chapter-05-lock-selection' },
          ],
        },
        {
          text: 'SQL 与 Schema 特性',
          collapsed: true,
          items: [
            { text: '字符集与排序规则', link: '/mysql/06-sql-and-schema/chapter-01-charset-collation' },
            { text: '窗口函数', link: '/mysql/06-sql-and-schema/chapter-02-window-function' },
            { text: 'CTE', link: '/mysql/06-sql-and-schema/chapter-03-cte' },
            { text: 'JSON', link: '/mysql/06-sql-and-schema/chapter-04-json' },
            { text: '生成列', link: '/mysql/06-sql-and-schema/chapter-05-generated-column' },
            { text: '分区表', link: '/mysql/06-sql-and-schema/chapter-06-partition' },
            { text: '存储过程与触发器', link: '/mysql/06-sql-and-schema/chapter-07-stored-procedure' },
          ],
        },
        {
          text: '复制与扩展架构',
          collapsed: true,
          items: [
            { text: '复制机制：异步复制', link: '/mysql/07-replication-and-architecture/chapter-01-binlog-replication' },
            { text: '复制机制：GTID', link: '/mysql/07-replication-and-architecture/chapter-02-gtid' },
            { text: '复制机制：组复制', link: '/mysql/07-replication-and-architecture/chapter-03-group-replication' },
            { text: '架构扩展：读写分离', link: '/mysql/07-replication-and-architecture/chapter-04-read-write-split' },
            { text: '架构扩展：高可用方案', link: '/mysql/07-replication-and-architecture/chapter-05-ha-solution' },
            { text: '架构扩展：分库分表', link: '/mysql/07-replication-and-architecture/chapter-06-sharding' },
          ],
        },
        {
          text: '运维管理',
          collapsed: true,
          items: [
            { text: '备份恢复', link: '/mysql/08-operations/chapter-01-backup-restore' },
            { text: '内置诊断数据源', link: '/mysql/08-operations/chapter-02-observability' },
            { text: '监控、告警与慢查询', link: '/mysql/08-operations/chapter-03-monitoring' },
            { text: '安全与用户管理', link: '/mysql/08-operations/chapter-04-security' },
            { text: '日常维护', link: '/mysql/08-operations/chapter-05-maintenance' },
            { text: '连接管理', link: '/mysql/08-operations/chapter-06-connection-mgmt' },
            { text: '在线 DDL', link: '/mysql/08-operations/chapter-07-online-ddl' },
            { text: '数据迁移', link: '/mysql/08-operations/chapter-08-data-migration' },
          ],
        },
        {
          text: '任务指南',
          collapsed: true,
          items: [
            { text: '版本、产品与部署选型', link: '/mysql/10-practice/chapter-01-version-and-selection' },
            { text: '安装部署与配置', link: '/mysql/10-practice/chapter-02-installation' },
            { text: '首次生产部署', link: '/mysql/10-practice/chapter-03-first-production' },
            { text: '常见问题与避坑指南', link: '/mysql/10-practice/chapter-04-common-issues' },
            { text: '性能调优实战', link: '/mysql/10-practice/chapter-05-performance-tuning' },
            { text: 'SQL 规范与最佳实践', link: '/mysql/10-practice/chapter-06-sql-best-practices' },
          ],
        },
        {
          text: '参考手册',
          collapsed: true,
          items: [
            { text: '常用参数速查', link: '/mysql/reference/parameters' },
            { text: '常用数据类型速查', link: '/mysql/reference/types' },
            { text: '常用函数速查', link: '/mysql/reference/functions' },
            { text: '常用错误码速查', link: '/mysql/reference/errors' },
          ],
        },
      ],
      '/postgresql/': [
        { text: 'PostgreSQL 知识库', link: '/postgresql/' },
        {
          text: 'PG 到底特殊在哪',
          collapsed: true,
          items: [
            { text: '认识 PostgreSQL', link: '/postgresql/01-pg-unique/chapter-01-pg-overview' },
            { text: '类型系统', link: '/postgresql/01-pg-unique/chapter-02-type-system' },
            { text: 'MVCC 机制', link: '/postgresql/01-pg-unique/chapter-03-mvcc' },
            { text: 'VACUUM 机制', link: '/postgresql/01-pg-unique/chapter-04-vacuum' },
          ],
        },
        {
          text: '内部架构',
          collapsed: true,
          items: [
            { text: '进程与内存架构', link: '/postgresql/02-architecture/chapter-01-process-memory' },
            { text: 'WAL 日志与崩溃恢复', link: '/postgresql/02-architecture/chapter-02-wal' },
            { text: '数据页与存储结构', link: '/postgresql/02-architecture/chapter-03-data-page' },
            { text: 'Checkpoint 与脏页刷新', link: '/postgresql/02-architecture/chapter-04-checkpoint' },
          ],
        },
        {
          text: 'SQL 能力',
          collapsed: true,
          items: [
            { text: '窗口函数', link: '/postgresql/03-sql-power/chapter-01-window-function' },
            { text: 'CTE 与递归', link: '/postgresql/03-sql-power/chapter-02-cte-recursive' },
            { text: 'JSONB', link: '/postgresql/03-sql-power/chapter-03-jsonb' },
            { text: '全文搜索', link: '/postgresql/03-sql-power/chapter-04-full-text-search' },
            { text: 'PG 独有的 DML', link: '/postgresql/03-sql-power/chapter-05-returning-dml' },
          ],
        },
        {
          text: '索引深入',
          collapsed: true,
          items: [
            { text: '索引类型', link: '/postgresql/04-indexing/chapter-01-index-types' },
            { text: '索引设计', link: '/postgresql/04-indexing/chapter-02-index-design' },
            { text: 'EXPLAIN 深入', link: '/postgresql/04-indexing/chapter-03-explain' },
            { text: '表分区', link: '/postgresql/04-indexing/chapter-04-partitioning' },
          ],
        },
        {
          text: '事务与并发',
          collapsed: true,
          items: [
            { text: '隔离级别', link: '/postgresql/05-transactions/chapter-01-isolation-levels' },
            { text: '锁机制', link: '/postgresql/05-transactions/chapter-02-locking' },
            { text: '咨询锁', link: '/postgresql/05-transactions/chapter-03-advisory-lock' },
            { text: '并发实战', link: '/postgresql/05-transactions/chapter-04-concurrency-patterns' },
          ],
        },
        {
          text: '存储过程与触发器',
          collapsed: true,
          items: [
            { text: 'PL/pgSQL 基础', link: '/postgresql/06-plpgsql/chapter-01-plpgsql-basics' },
            { text: '触发器', link: '/postgresql/06-plpgsql/chapter-02-triggers' },
            { text: '什么时候用存储过程', link: '/postgresql/06-plpgsql/chapter-03-when-to-use' },
          ],
        },
        {
          text: '性能优化',
          collapsed: true,
          items: [
            { text: '配置调优', link: '/postgresql/07-performance/chapter-01-config-tuning' },
            { text: '查询优化', link: '/postgresql/07-performance/chapter-02-query-optimization' },
            { text: '扩展策略', link: '/postgresql/07-performance/chapter-03-scaling' },
          ],
        },
        {
          text: '监控体系',
          collapsed: true,
          items: [
            { text: '系统视图监控', link: '/postgresql/08-monitoring/chapter-01-pg-stat-views' },
            { text: 'pg_stat_statements', link: '/postgresql/08-monitoring/chapter-02-pg-stat-statements' },
            { text: 'Prometheus + Grafana', link: '/postgresql/08-monitoring/chapter-03-prometheus-grafana' },
            { text: '日志分析与审计', link: '/postgresql/08-monitoring/chapter-04-log-analysis' },
          ],
        },
        {
          text: '高可用与复制',
          collapsed: true,
          items: [
            { text: '流复制', link: '/postgresql/09-ha/chapter-01-streaming-replication' },
            { text: '逻辑复制', link: '/postgresql/09-ha/chapter-02-logical-replication' },
            { text: '高可用方案', link: '/postgresql/09-ha/chapter-03-ha-solutions' },
            { text: '备份恢复', link: '/postgresql/09-ha/chapter-04-backup-restore' },
          ],
        },
        {
          text: '扩展与生态',
          collapsed: true,
          items: [
            { text: '扩展机制', link: '/postgresql/10-ecosystem/chapter-01-extension-system' },
            { text: 'FDW 外部数据', link: '/postgresql/10-ecosystem/chapter-02-fdw' },
            { text: '专业扩展（PostGIS/TimescaleDB/pgvector）', link: '/postgresql/10-ecosystem/chapter-03-specialized' },
          ],
        },
        {
          text: '安全与运维',
          collapsed: true,
          items: [
            { text: '用户与安全', link: '/postgresql/11-ops/chapter-01-user-security' },
            { text: '日常维护', link: '/postgresql/11-ops/chapter-02-maintenance' },
            { text: '数据迁移', link: '/postgresql/11-ops/chapter-03-migration' },
          ],
        },
        {
          text: '生产避坑指南',
          collapsed: true,
          items: [
            { text: '事务 ID 回卷', link: '/postgresql/12-production-pitfalls/chapter-01-xid-wraparound' },
            { text: '表膨胀检测与治理', link: '/postgresql/12-production-pitfalls/chapter-02-table-bloat' },
            { text: '执行计划翻转', link: '/postgresql/12-production-pitfalls/chapter-03-plan-flip' },
            { text: '锁等待排查', link: '/postgresql/12-production-pitfalls/chapter-04-lock-troubleshooting' },
          ],
        },
        {
          text: '参考手册',
          collapsed: true,
          items: [
            { text: '参数速查', link: '/postgresql/reference/parameters' },
            { text: '类型速查', link: '/postgresql/reference/types' },
            { text: '函数速查', link: '/postgresql/reference/functions' },
            { text: '错误码速查', link: '/postgresql/reference/errors' },
          ],
        },
        {
          text: '教程',
          collapsed: true,
          items: [
            { text: '安装部署与环境配置', link: '/postgresql/tutorials/installation' },
            { text: '第一个数据库', link: '/postgresql/tutorials/first-db' },
            { text: 'MySQL 转 PG', link: '/postgresql/tutorials/mysql-to-pg' },
            { text: '首次生产部署', link: '/postgresql/tutorials/first-production' },
          ],
        },
      ],
      '/redis/': [
        { text: 'Redis 知识库', link: '/redis/' },
        {
          text: '数据模型',
          collapsed: true,
          items: [
            { text: '概览', link: '/redis/01-data-model/chapter-01-overview' },
            { text: '基础类型', link: '/redis/01-data-model/chapter-02-basic-types' },
            { text: '高级数据能力', link: '/redis/01-data-model/chapter-03-advanced-types' },
            { text: '数据结构', link: '/redis/01-data-model/chapter-04-data-structures' },
            { text: '对象编码', link: '/redis/01-data-model/chapter-05-object-encoding' },
            { text: '数据模型生产案例', link: '/redis/01-data-model/chapter-06-production-cases' },
          ],
        },
        {
          text: '单机核心',
          collapsed: true,
          items: [
            { text: '线程模型', link: '/redis/02-standalone-core/chapter-01-thread-model' },
            { text: '命令与 RESP', link: '/redis/02-standalone-core/chapter-02-command-resp' },
            { text: '事务与 Lua', link: '/redis/02-standalone-core/chapter-03-transaction-lua' },
            { text: 'Pipeline 与 Pub/Sub', link: '/redis/02-standalone-core/chapter-04-pipeline-pubsub' },
            { text: '持久化 RDB 与 AOF', link: '/redis/02-standalone-core/chapter-05-persistence' },
            { text: '过期与淘汰', link: '/redis/02-standalone-core/chapter-06-expiration-eviction' },
            { text: '单机核心生产案例', link: '/redis/02-standalone-core/chapter-07-production-cases' },
          ],
        },
        {
          text: '高可用',
          collapsed: true,
          items: [
            { text: '高可用方案选型', link: '/redis/03-high-availability/chapter-01-overview' },
            { text: '主从复制', link: '/redis/03-high-availability/chapter-02-replication' },
            { text: '哨兵', link: '/redis/03-high-availability/chapter-03-sentinel' },
            { text: '集群', link: '/redis/03-high-availability/chapter-04-cluster' },
            { text: '高可用生产案例', link: '/redis/03-high-availability/chapter-05-production-cases' },
          ],
        },
        {
          text: '运维管理',
          collapsed: true,
          items: [
            { text: '客户端连接与故障处理', link: '/redis/04-operations/chapter-01-client-connection' },
            { text: '安全与访问控制', link: '/redis/04-operations/chapter-02-security-access' },
            { text: '备份、恢复与升级', link: '/redis/04-operations/chapter-03-backup-recovery' },
            { text: '性能', link: '/redis/04-operations/chapter-04-performance' },
            { text: '排障', link: '/redis/04-operations/chapter-05-troubleshooting' },
            { text: '监控', link: '/redis/04-operations/chapter-06-monitoring' },
            { text: '大 Key 与热 Key', link: '/redis/04-operations/chapter-07-big-hot-key' },
            { text: '上线检查清单', link: '/redis/04-operations/chapter-08-pitfalls' },
          ],
        },
        {
          text: '实战',
          collapsed: true,
          items: [
            { text: '在本机安装 Redis', link: '/redis/05-practice/chapter-01-installation' },
            { text: '常见任务上手', link: '/redis/05-practice/chapter-02-first-app' },
            { text: '首次生产部署', link: '/redis/05-practice/chapter-03-first-production' },
          ],
        },
        {
          text: '参考手册',
          collapsed: true,
          items: [
            { text: '配置参数参考', link: '/redis/reference/parameters' },
            { text: '常用命令速查', link: '/redis/reference/commands' },
            { text: '常见错误与连接问题', link: '/redis/reference/errors' },
          ],
        },
      ],
      '/spring/': [
        { text: 'Spring 知识库', link: '/spring/' },
        {
          text: '核心原理',
          collapsed: true,
          items: [
            { text: 'Spring 概览', link: '/spring/01-core/chapter-01-spring-overview' },
            { text: 'IoC 容器', link: '/spring/01-core/chapter-02-ioc-container' },
            { text: 'Bean 完整生命周期', link: '/spring/01-core/chapter-03-bean-lifecycle' },
            { text: '依赖注入', link: '/spring/01-core/chapter-04-dependency-injection' },
            { text: 'AOP 面向切面编程', link: '/spring/01-core/chapter-05-aop' },
            { text: '循环依赖与三级缓存', link: '/spring/01-core/chapter-06-circular-dependency' },
            { text: '条件装配与 Profile', link: '/spring/01-core/chapter-07-conditional-profile' },
            { text: '踩坑案例集', link: '/spring/01-core/chapter-08-pitfalls-and-cases' },
          ],
        },
        {
          text: 'Spring Boot',
          collapsed: true,
          items: [
            { text: '自动配置原理', link: '/spring/02-spring-boot/chapter-01-autoconfiguration' },
            { text: 'Starter 机制', link: '/spring/02-spring-boot/chapter-02-starter' },
            { text: '外部化配置', link: '/spring/02-spring-boot/chapter-03-configuration' },
            { text: '内嵌容器', link: '/spring/02-spring-boot/chapter-04-embedded-server' },
            { text: '启动流程与启动参数', link: '/spring/02-spring-boot/chapter-05-startup' },
            { text: 'Actuator 监控', link: '/spring/02-spring-boot/chapter-06-actuator' },
            { text: 'DevTools 热部署', link: '/spring/02-spring-boot/chapter-07-devtools' },
          ],
        },
        {
          text: 'Web 开发',
          collapsed: true,
          items: [
            { text: 'Spring MVC', link: '/spring/03-web/chapter-01-spring-mvc' },
            { text: '全局异常处理', link: '/spring/03-web/chapter-03-global-exception' },
            { text: '参数校验与数据绑定', link: '/spring/03-web/chapter-04-validation-binding' },
            { text: '拦截器与过滤器', link: '/spring/03-web/chapter-05-interceptor-filter' },
            { text: 'WebFlux 响应式编程', link: '/spring/03-web/chapter-06-webflux' },
            { text: 'WebSocket 实时通信', link: '/spring/03-web/chapter-07-websocket' },
            { text: 'Server-Sent Events', link: '/spring/03-web/chapter-08-sse' },
            { text: '文件上传与下载', link: '/spring/03-web/chapter-09-file-upload-download' },
            { text: 'API 文档', link: '/spring/03-web/chapter-10-api-doc' },
          ],
        },
        {
          text: '数据访问',
          collapsed: true,
          items: [
            { text: 'JdbcTemplate', link: '/spring/04-data-access/chapter-01-jdbc-template' },
            { text: 'MyBatis 集成', link: '/spring/04-data-access/chapter-02-mybatis-integration' },
            { text: 'Spring Data JPA', link: '/spring/04-data-access/chapter-03-jpa' },
            { text: '事务管理', link: '/spring/04-data-access/chapter-04-transaction' },
            { text: 'MyBatis vs JPA 选型', link: '/spring/04-data-access/chapter-05-mybatis-vs-jpa' },
            { text: '多数据源', link: '/spring/04-data-access/chapter-06-multi-datasource' },
            { text: '数据库迁移', link: '/spring/04-data-access/chapter-07-flyway-liquibase' },
            { text: '响应式数据访问', link: '/spring/04-data-access/chapter-08-r2dbc' },
            { text: 'Elasticsearch 集成', link: '/spring/04-data-access/chapter-09-elasticsearch-integration' },
            { text: 'Redis 集成', link: '/spring/04-data-access/chapter-10-redis-integration' },
            { text: '缓存抽象', link: '/spring/04-data-access/chapter-11-caching' },
          ],
        },
        {
          text: '安全',
          collapsed: true,
          items: [
            { text: '安全架构', link: '/spring/05-security/chapter-01-security-architecture' },
            { text: '认证机制', link: '/spring/05-security/chapter-02-authentication' },
            { text: '授权模型', link: '/spring/05-security/chapter-03-authorization' },
            { text: '安全最佳实践', link: '/spring/05-security/chapter-04-security-practice' },
          ],
        },
        {
          text: '可观测性',
          collapsed: true,
          items: [
            { text: '日志体系', link: '/spring/06-observability/chapter-01-logging' },
            { text: '指标监控', link: '/spring/06-observability/chapter-02-metrics' },
            { text: '链路追踪', link: '/spring/06-observability/chapter-03-tracing' },
            { text: '生产问题排查', link: '/spring/06-observability/chapter-04-production-debug' },
          ],
        },
        {
          text: '异步与消息',
          collapsed: true,
          items: [
            { text: '事件机制', link: '/spring/07-async-and-messaging/chapter-01-event' },
            { text: '异步处理', link: '/spring/07-async-and-messaging/chapter-02-async' },
            { text: '定时任务', link: '/spring/07-async-and-messaging/chapter-03-scheduling' },
            { text: '消息集成', link: '/spring/07-async-and-messaging/chapter-04-messaging' },
          ],
        },
        {
          text: '测试',
          collapsed: true,
          items: [
            { text: '单元测试', link: '/spring/08-testing/chapter-01-unit-test' },
            { text: '集成测试', link: '/spring/08-testing/chapter-02-integration-test' },
            { text: 'Testcontainers 与数据库测试', link: '/spring/08-testing/chapter-03-testcontainers' },
            { text: 'API 测试与契约测试', link: '/spring/08-testing/chapter-04-api-test' },
          ],
        },
        {
          text: '分布式系统',
          collapsed: true,
          items: [
            { text: '分布式锁', link: '/spring/09-distributed/chapter-01-distributed-lock' },
            { text: '分布式事务', link: '/spring/09-distributed/chapter-02-distributed-transaction' },
            { text: '服务注册与发现', link: '/spring/09-distributed/chapter-03-service-discovery' },
            { text: '服务调用', link: '/spring/09-distributed/chapter-04-service-call' },
            { text: '服务容错', link: '/spring/09-distributed/chapter-05-circuit-breaker' },
            { text: '配置中心', link: '/spring/09-distributed/chapter-06-config-center' },
            { text: 'API 网关', link: '/spring/09-distributed/chapter-07-api-gateway' },
          ],
        },
        {
          text: '生产化',
          collapsed: true,
          items: [
            { text: '连接池与容器调优', link: '/spring/10-production/chapter-01-pool-tuning' },
            { text: '容器化部署', link: '/spring/10-production/chapter-02-containerization' },
            { text: 'GraalVM 原生镜像', link: '/spring/10-production/chapter-03-graalvm' },
            { text: 'JVM 调优', link: '/spring/10-production/chapter-05-jvm-tuning' },
          ],
        },
        {
          text: 'AI 应用',
          collapsed: true,
          items: [
            { text: 'Spring AI 概览与工程接入', link: '/spring/12-ai/chapter-01-spring-ai-overview' },
            { text: 'ChatClient 与调用链', link: '/spring/12-ai/chapter-02-chat-client' },
            { text: '提示词与结构化输出', link: '/spring/12-ai/chapter-03-prompt-and-structured-output' },
            { text: '对话记忆', link: '/spring/12-ai/chapter-04-chat-memory' },
            { text: 'RAG 与向量存储', link: '/spring/12-ai/chapter-05-rag-and-vector-store' },
            { text: '工具调用', link: '/spring/12-ai/chapter-06-tool-calling' },
            { text: 'MCP 集成', link: '/spring/12-ai/chapter-07-mcp' },
            { text: '可观测性与评估', link: '/spring/12-ai/chapter-08-observability-and-evaluation' },
          ],
        },
        {
          text: '实战',
          collapsed: true,
          items: [
            { text: '构建与部署', link: '/spring/11-practice/chapter-01-build-deploy' },
            { text: '第一个 Spring Boot 应用', link: '/spring/11-practice/chapter-02-first-app' },
            { text: '首次生产部署', link: '/spring/11-practice/chapter-03-first-production' },
            { text: 'AOP 实战：切点表达式与自定义注解', link: '/spring/11-practice/chapter-04-aop-in-action' },
          ],
        },
        {
          text: '参考手册',
          collapsed: true,
          items: [
            { text: '注解速查', link: '/spring/reference/annotations' },
            { text: 'Starter 速查', link: '/spring/reference/starters' },
          ],
        },
      ],
      '/unity/': [
        { text: 'Unity 游戏开发', link: '/unity/' },
        {
          text: '上手与工具链',
          collapsed: true,
          items: [
            { text: '游戏开发与 Unity 的定位', link: '/unity/01-getting-started/chapter-01-why-unity' },
            { text: '安装 Unity Hub 与选择 LTS 版本', link: '/unity/01-getting-started/chapter-02-installation' },
            { text: '编辑器界面与工作区', link: '/unity/01-getting-started/chapter-03-editor-workspace' },
            { text: '第一个项目：场景、GameObject 与组件', link: '/unity/01-getting-started/chapter-04-first-project' },
          ],
        },
        {
          text: 'Unity 脚本基础',
          collapsed: true,
          items: [
            { text: 'MonoBehaviour 与生命周期', link: '/unity/02-unity-scripting/chapter-01-monobehaviour-lifecycle' },
            { text: '常用 API：Transform、Time、GameObject', link: '/unity/02-unity-scripting/chapter-02-core-api' },
            { text: '输入系统', link: '/unity/02-unity-scripting/chapter-03-input' },
            { text: 'Unity 的 C# 约定：序列化与 Inspector', link: '/unity/02-unity-scripting/chapter-04-serialization-inspector' },
          ],
        },
        {
          text: '场景与核心概念',
          collapsed: true,
          items: [
            { text: '场景、坐标系与 Transform', link: '/unity/03-scene-core/chapter-01-scene-transform' },
            { text: '组件与消息', link: '/unity/03-scene-core/chapter-02-components-messages' },
            { text: '预制体与实例化', link: '/unity/03-scene-core/chapter-03-prefab-instantiation' },
            { text: '时间与帧循环', link: '/unity/03-scene-core/chapter-04-frame-loop' },
          ],
        },
        {
          text: '玩法基础',
          collapsed: true,
          items: [
            { text: '物理：Rigidbody 与 Collider', link: '/unity/04-gameplay/chapter-01-physics-rigidbody-collider' },
            { text: '碰撞检测与触发器', link: '/unity/04-gameplay/chapter-02-collision-triggers' },
            { text: 'UI：Canvas 与 UGUI', link: '/unity/04-gameplay/chapter-03-ui-canvas-ugui' },
            { text: '动画：Animator 与状态机', link: '/unity/04-gameplay/chapter-04-animator' },
            { text: '音频', link: '/unity/04-gameplay/chapter-05-audio' },
          ],
        },
        {
          text: '工程实践',
          collapsed: true,
          items: [
            { text: '脚本架构与组件化设计', link: '/unity/05-engineering/chapter-01-script-architecture' },
            { text: '事件系统与解耦', link: '/unity/05-engineering/chapter-02-event-system' },
            { text: '数据持久化：PlayerPrefs / JSON / ScriptableObject', link: '/unity/05-engineering/chapter-03-data-persistence' },
            { text: '调试与 Profiler', link: '/unity/05-engineering/chapter-04-debugging-profiler' },
            { text: '版本控制与团队协作', link: '/unity/05-engineering/chapter-05-version-control' },
          ],
        },
        {
          text: '进阶与发布',
          collapsed: true,
          items: [
            { text: '跨平台打包与发布', link: '/unity/06-advanced/chapter-01-build-publish' },
            { text: '性能优化概览', link: '/unity/06-advanced/chapter-02-performance' },
          ],
        },
      ],
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/b1tzer/the-stack' }
    ],
    
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2024-2026 b1tzer'
    },
    
    search: {
      provider: 'local',
      // _render 是 VitePress 运行时支持的钩子，公开类型里没声明，这里显式断开类型约束
      options: { _render: renderForSearch } as unknown as DefaultTheme.LocalSearchOptions,
    }
  }
}))
