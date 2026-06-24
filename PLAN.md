# 微信 RPA 平台 - 开发计划

## 项目概述

构建一个微信 RPA（机器人流程自动化）平台，前端采用 Windows 窗口风格，与微信窗口并列展示，利用 OCR 技术识别微信前 5 个对话数据并传入 RPA 流程。

---

## 技术栈

| 层级 | 技术选型 | 理由 |
|------|---------|------|
| 前端 | Electron + React + TypeScript | 桌面应用、窗口管理、可嵌入浏览器 |
| UI框架 | Win11 Fluent Design 风格 / CSS | 模拟 Windows 原生窗口外观 |
| OCR引擎 | PaddleOCR(本地子进程，优先) / Tesseract.js(备选) | 中文识别率高，纯截图无封号风险 |
| 屏幕捕获 | screenshot-desktop + sharp(裁切) | 截取微信窗口指定区域 |
| 窗口管理 | Electron BrowserWindow + win32 API | 并列显示、窗口定位 |
| 后端 | Node.js (Electron main process) | 控制RPA流程 |
| 数据流 | IPC (Electron main↔renderer) | 进程间通信 |

---

## 开发里程碑

### Phase 0: 项目初始化（1天）

- [x] `npm init` + Electron + React + TypeScript 脚手架
- [x] 配置 `electron-builder` 打包
- [x] 配置 `electron-forge` 或 `vite-plugin-electron`
- [ ] 安装核心依赖：`tesseract.js`, `robotjs`, `screenshot-desktop`
- [ ] ESLint + Prettier 配置

### Phase 1: Windows 风格窗口 UI（3天）

- [x] 实现 Windows 11 风格窗口外壳
  - 标题栏（应用图标、标题、最小化/最大化/关闭按钮）
  - 圆角边框、Mica/Acrylic 半透明效果
  - 可拖拽、可缩放
- [x] 窗口内部布局
  - 左侧：RPA 控制面板（对话列表 + 操作按钮）
  - 右侧：对话详情 + OCR 结果展示
  - 底部状态栏（连接状态、RPA 运行状态）
- [x] 微信窗口自动并列定位
  - 检测微信窗口句柄 (win32 `FindWindow`)
  - 计算 Windows 磁贴布局（各占 50% 宽度）
  - 自动调整 RPA 窗口位置 `setBounds()`

### Phase 2: 屏幕截图与 OCR（5天）核心

> **重要**：不使用 wx-cli（有封号风险），全程纯 OCR + 屏幕截图方案，仅读取屏幕像素，不接触微信数据库/内存/网络。

- [x] **2.1** 枚举前 5 个微信对话（纯OCR）
  - 截取微信左侧会话列表面板
  - OCR 识别每个会话项的昵称、最后消息预览、时间
  - 通过布局间距分割出前 5 个会话项
  - 未读红点通过颜色检测（像素RGB匹配红色圆点区域）
- [x] **2.2** 截取微信窗口指定区域
  - 获取微信窗口位置和尺寸 (win32 `FindWindow` + `GetWindowRect`)
  - 按 UI 布局比例裁切区域：
    - 会话列表区：左侧面板顶部 ~5 个会话项高度
    - 聊天内容区：右侧消息区域
    - 输入框区域：底部输入框
  - DPI 感知：读取系统缩放比动态计算像素坐标
- [x] **2.3** OCR 识别（核心）
  - 优先方案：PaddleOCR（通过本地 Python 子进程调用，中文识别率远超 Tesseract）
  - 备选方案：Tesseract.js（纯 JS，免 Python 依赖）
  - 识别内容结构化：
    - 会话列表 → 昵称 + 最后消息 + 时间戳 + 未读数
    - 聊天区域 → 发送者 + 消息文本 + 时间
  - 后处理：正则清洗、模糊匹配纠错、区域-字段映射
- [x] **2.4** 数据结构定义
  ```
  Conversation {
    id: string              // 自生成（基于截图位置）
    name: string            // OCR 识别的昵称
    type: 'private' | 'group'  // 通过头像图标判断（群头像为九宫格）
    lastMessage: string     // OCR 识别的最后消息预览
    unreadCount: number     // 红点像素检测
    messages: Message[]
  }
  Message {
    id: string
    sender: string
    content: string
    timestamp: Date
    type: 'text' | 'image' | 'file' | 'link'  // OCR + 图标匹配判断
  }
  ```
- [ ] **2.5** 增量更新与缓存
  - 定时截图刷新（轮询模式，间隔可配置，默认 3s）
  - 图像差异检测（像素哈希比对），仅对变化区域重新 OCR
  - 截图缓存池，避免重复截取同帧

### Phase 3: RPA 引擎核心（5天）

- [x] **3.1** RPA 任务调度器
  - 任务定义 DSL（YAML/JSON 配置）
  - 任务队列（串行/并行执行）
  - 条件分支、循环、延时控制
- [ ] **3.2** RPA 操作原语
  - `screenshot()` - 截图
  - `ocr(region)` - OCR 识别
  - `click(x, y)` - 鼠标点击
  - `type(text)` - 键盘输入
  - `scroll(direction, count)` - 滚动
  - `wait(ms)` - 等待
  - `if(condition, then, else)` - 条件判断
- [x] **3.3** 预置 RPA 流程
  - 「获取前5个对话」流程
  - 「自动回复」流程（后续）
  - 「消息转发」流程（后续）
- [ ] **3.4** 运行日志与录制回放
  - 记录每步操作和截图
  - 回放历史操作

### Phase 4: 集成与联调（3天）

- [ ] OCR 数据 -> RPA 引擎数据管道
- [ ] 前端实时展示 RPA 执行状态
- [ ] 错误处理和重试机制
- [ ] 性能优化（截图/OCR 并行、缓存）

### Phase 5: 打包与优化（2天）

- [ ] Electron Builder 打包 Windows exe
- [ ] 自动更新 (electron-updater)
- [ ] 系统托盘、开机自启
- [ ] 使用文档

---

## 第一阶段详细设计：OCR 识别前 5 个微信对话

### 流程图

```
[检测微信窗口] → [截图左侧会话列表] → [裁切前5个会话项] → [逐项OCR识别]
                                                              ↓
[展示对话列表] ← [结构化数据解析] ← [昵称/消息/时间/红点提取]
                                                              ↓
[用户选择对话] → [点击进入聊天] → [截图聊天区] → [OCR识别消息] → [RPA处理]
```

**纯 OCR 方案安全性**：全程只读取屏幕像素，不注入、不读取数据库、不截获网络，无封号风险。

### 实现步骤

1. **窗口定位**：通过 win32 API `FindWindow('WeChatMainWndForPC')` 找到微信窗口
2. **会话列表截图**：截取微信左侧面板顶部区域（约前5项），按会话项高度等比裁切
3. **OCR识别**：PaddleOCR（优先）或 Tesseract.js 识别中文文本
4. **数据解析**：提取会话名、最后消息、未读数（红点像素检测）
5. **RPA注入**：将解析结果作为 RPA 变量，供后续流程使用

### 关键技术点

- **中文 OCR 准确率**：需加载 `chi_sim` 语言包，考虑 PaddleOCR 替代方案
- **DPI适配**：不同缩放比例下截图坐标需动态计算
- **微信窗口变化**：需处理窗口最小化、窗口切换等场景
- **性能**：OCR 每次约 500ms-2s，需控制轮询频率

---

## 项目目录结构

```
autowx/
├── package.json
├── electron.vite.config.ts
├── tsconfig.json
├── src/
│   ├── main/                    # Electron 主进程
│   │   ├── index.ts             # 入口
│   │   ├── window.ts            # 窗口管理（并列定位）
│   │   ├── capture.ts           # 屏幕截图
│   │   ├── ocr.ts               # OCR 引擎封装
│   │   ├── rpa/                 # RPA 引擎
│   │   │   ├── scheduler.ts     # 任务调度
│   │   │   ├── actions.ts       # 操作原语
│   │   │   ├── flow.ts          # 流程定义
│   │   │   └── recorder.ts      # 录制回放
│   │   └── ipc-handlers.ts      # IPC 通信
│   ├── renderer/                # 前端渲染
│   │   ├── index.html
│   │   ├── App.tsx
│   │   ├── components/
│   │   │   ├── WinWindow/       # Windows 风格外壳
│   │   │   │   ├── TitleBar.tsx
│   │   │   │   ├── WindowFrame.tsx
│   │   │   │   └── StatusBar.tsx
│   │   │   ├── RpaPanel/        # RPA 控制面板
│   │   │   │   ├── FlowList.tsx
│   │   │   │   ├── FlowEditor.tsx
│   │   │   │   └── RunButton.tsx
│   │   │   ├── ChatPanel/       # 对话面板
│   │   │   │   ├── ConversationList.tsx
│   │   │   │   ├── MessageView.tsx
│   │   │   │   └── OcrResult.tsx
│   │   │   └── StatusBar/       # 底部状态栏
│   │   ├── hooks/
│   │   │   ├── useRpa.ts
│   │   │   ├── useOcr.ts
│   │   │   └── useWindowAlign.ts
│   │   └── styles/
│   │       ├── win11.css        # Win11 设计 token
│   │       └── fluent.css       # Fluent Design 组件
│   └── shared/
│       ├── types.ts             # 共享类型定义
│       └── constants.ts
├── resources/                   # 静态资源
│   └── tessdata/                # OCR 语言包
│       └── chi_sim.traineddata
└── scripts/
    └── setup.ts                 # 初始化脚本
```

---

## 风险与备选方案

| 风险 | 影响 | 备选方案 |
|------|------|---------|
| Tesseract.js 中文识别率低 | 数据提取不准 | 切换 PaddleOCR（本地Python子进程）|
| 微信窗口无法定位 | 截图失败 | 让用户手动框选区域 |
| Electron 打包体积过大 | 分发困难 | Tauri 替代方案 |
| 微信更新UI变化 | OCR 解析规则失效 | 维护多版本解析模板，区域坐标可配置化 |
| PaddleOCR 需要 Python 环境 | 用户缺少依赖 | 内嵌 Python runtime 或 fallback 到 Tesseract.js |
| 系统DPI缩放不一致 | 截图坐标偏移 | 运行时读取 DPI 缩放比动态适配 |
