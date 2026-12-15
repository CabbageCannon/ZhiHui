# 知会 学术会议管理系统

React + TypeScript + FastAPI + SQLAlchemy 的数据库系统课程项目。包含会议门户、作者投稿、专家评审、管理员后台和参会报名。项目设计在编码前编写，见 `docs/PRD.md` 和 `docs/项目设计书.md`。

## 快速启动 Windows PowerShell

要求 Python 3.12+、Node.js 20.19+。以下命令从项目根目录执行。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-lock.txt
Push-Location backend
..\.venv\Scripts\python.exe -m app.seed
Pop-Location
Push-Location frontend
npm ci
npm run build
Pop-Location
Push-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

访问 **http://127.0.0.1:8000**；接口文档为 **http://127.0.0.1:8000/docs**。构建必须在启动后端之前完成，后端启动时才挂载静态页面。

也可以执行 `./scripts/start.ps1`，自动创建环境、安装缺失依赖、初始化、构建并启动。重复执行初始化不会覆盖现有数据；脚本的 `-Install` 参数可强制重装依赖。修改前端代码后重新构建并重启后端，或者使用下述开发方式。

## 演示账户

|角色|邮箱|密码|
|---|---|---|
|管理员|admin@conference.example.com|Admin123!|
|投稿作者|author@conference.example.com|Author123!|
|专家一|expert1@conference.example.com|Expert123!|
|专家二|expert2@conference.example.com|Expert123!|
|专家三|expert3@conference.example.com|Expert123!|

登录页按钮可填入示例账户。邮箱属于保留的 example.com 域，仅供本地演示。初始数据包含三篇论文：论文 1 已提交待分配、论文 2 为草稿、论文 3 已分配给专家一与专家二，可直接演示双专家评审闭环。演示 PDF 是本项目自行生成的有效文档。

## 开发方式

先按快速启动安装依赖和初始化，再在两个终端分别执行：

```powershell
# 终端一，从根目录进入 backend
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

```powershell
# 终端二，从根目录进入 frontend
cd frontend
npm run dev
```

访问 Vite 打印的地址（默认 http://127.0.0.1:5173），`/api` 会代理至 8000。请统一使用同一主机名，避免 localhost 与 127.0.0.1 的 cookie 混用。

## 向量匹配

管理员在「评审分配」可选择「关键词生成草案」或「向量匹配生成草案」。向量模式使用论文中英文标题、摘要片段、关键词和专家领域词，按余弦相似度排序。分数低于 0.45 的候选不会进入草案。关键词命中数、当前任务量和专家 ID 用于处理同分。目前 0.45 是演示阈值，语义相似度仅在本次生成后显示。

向量匹配需要在同一台机器运行 [Ollama](https://ollama.com/)，并拉取约 610 MiB 的多语言模型：

```powershell
ollama pull qwen3-embedding:0.6b
```

如果 Ollama 未自动启动，另开终端运行 `ollama serve`。应用只请求 `127.0.0.1:11434`，使用本地模型生成向量。可在 `backend/.env` 设置 `OLLAMA_EMBEDDING_MODEL` 更换模型。模型不可用、返回异常或超时时，页面提示并用关键词生成草案。应用启动不依赖 Ollama，SQLite 无需迁移。

两种方式都检查利益冲突和剩余容量，并保留已有映射。想重新匹配某篇已有草案的论文，可先移除该论文的未发布映射，再生成。专家只能看到管理员已发布的任务。

## AI 评审意见分析

所有已分配专家正式提交后，管理员可在「论文管理」打开待决定录用的论文，点击匿名评审意见区的「AI 评审分析」。综合评价、论文优势、主要不足、评审分歧和处理建议仅保存在当前页面。刷新后可以重新分析，录用决定仍由管理员发布。

在本地 `backend/.env` 中配置以下变量，对照 `backend/.env.example`。密钥仅保存在后端。

```dotenv
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
```

设置有效的密钥后，可从项目根目录运行 `.\scripts\start.ps1 -Install` 安装新增 SDK、重新构建并启动。每次点击会向 DeepSeek 发送论文关键词、评审选项和去标识化后的评语。正文、附件和账号字段不在请求中。建议使用演示数据测试，真实会议请先确认政策允许将评语发送至外部服务。

## 邮件与数据库

默认 `MAIL_MODE=local`：不对外发送邮件，管理员在“邮件发件箱”展开邮件查看初始密码。注册响应不会返回密码。真实发送请将 `backend/.env.example` 复制为 `backend/.env`，设置 `MAIL_MODE=smtp` 和 SMTP 参数；失败记录可在后台重试。SMTP 发送经 API 请求同步处理，适合课程规模，批量大规模投递应改为后台队列。

默认数据存于 `backend/data/conference.db`，附件位于 `backend/data/uploads/`。备份时先停止后端，再一起复制这两处。不要只备份数据库而遗漏附件。

MySQL 8.0.16+：先创建数据库 `CREATE DATABASE conference CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`，然后设置 `DATABASE_URL=mysql+pymysql://用户名:密码@127.0.0.1:3306/conference?charset=utf8mb4`（特殊字符须 URL 编码），在 backend 目录运行初始化。`docs/schema-mysql.sql` 也提供独立建表脚本；与 ORM 自动建表二选一，不要重复执行。MySQL 连接兼容性仅做 DDL 编译验证，未连接真实 MySQL 实例。

不含演示数据的初始化：先设置 `ADMIN_EMAIL` 和至少 12 位的 `ADMIN_PASSWORD`，再运行 `python -m app.seed --no-demo`。已有数据库不会被覆盖；需要演示与正式数据隔离时，使用新的 DATABASE_URL。非本地环境应配置真实邮件、HTTPS、`COOKIE_SECURE=true`、允许来源，并去掉登录页演示账户提示。当前实现面向课程演示，尚未配置公网部署、登录限流、异步邮件队列或数据库版本迁移。

## 检查与打包

```powershell
cd backend
..\.venv\Scripts\python.exe -m pytest tests -q
```

若机器旧的 pytest 临时目录权限异常，可选择一个**全新**目录运行：`python -m pytest tests -q --basetemp=./artifacts/pytest-new`（先创建 artifacts 父目录）。测试使用独立数据库，不改动演示数据。

```powershell
# 项目根目录
.\.venv\Scripts\python.exe scripts/package_source.py
```

输出 `deliverables/会议系统源码.zip`，按白名单只打包应用源代码、依赖清单、初始化与测试脚本、SQL 和文档；排除第三方依赖、虚拟环境、构建目录、数据库、上传材料、环境凭据、浏览器缓存和测试中间文件。

## 代码导览

```text
backend/app/
  models.py        17 张关系表与约束
  schemas.py       输入校验与评审选项
  security.py      密码散列与 cookie 会话
  services.py      投稿校验、利益冲突、匹配与邮件
  routers/         auth / public / papers / reviews / admin
  seed.py          幂等初始化与演示数据
backend/tests/     隔离的业务集成测试
frontend/src/
  Public.tsx       会议门户
  Papers.tsx       工作概览、论文编辑、详情和结果
  Reviews.tsx      结构化评审
  Admin.tsx        专家、分配、报名和邮件
  ContentManager.tsx 会议内容、专题和报告管理
  Profile.tsx      账户与个人资料
docs/              设计、数据库、测试、报告和答辩资料
scripts/           启动、建表 SQL 导出、报告生成、源码打包
```

代码未将 AI 辅助隐瞒为个人独立成果。请结合 `docs/答辩与演示指南.md` 理解业务与 SQL，填写真实个人信息，并按学校实际报告模板检查排版后提交。五分钟视频需本人操作录制，演示脚本不能替代成片。
