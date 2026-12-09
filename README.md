# 宝宝成长记 · 科学喂养与护理记录（NAS 多设备同步 PWA）

面向 0–24 月龄宝宝（重点打磨新生儿与满月期体验）的轻量级科学育儿 Web PWA，支持**单容器（Node 24 + 内置 SQLite + SSE 实时推送）部署到家庭 NAS**，让爸爸妈妈及家人手机打开同一网址即可实时共享同一份喂养、换尿布、睡眠、补剂与成长记录。

---

## 核心特性

- **首次设置宝宝档案**：设置宝宝名字、生日（自动计算 `满 X 月零 Y 天`）、喂养方式与每日补剂；4–6 月龄前默认隐藏辅食记录，界面清爽易用。
- **多设备实时同步 + 离线队列**：基于服务端 SQLite + SSE（Server-Sent Events），任一手机新增/修改记录，另一部手机毫秒级自动同步；半夜断网或走出 Wi-Fi 时本地先记账，连网后自动补传合并。
- **分月龄动态育儿指南**：通过独立 HTTP JSON 接口动态获取各月龄注意事项与抚养技巧，支持自定义远程 JSON URL 或 OpenAI 兼容大模型接口，也可在 NAS `./data/guides/` 挂载自定义 JSON 覆盖。
- **导出为文档**：支持按日期范围一键导出 **Word（`.docx`）**、**PDF（打印排版）**、**Markdown（`.md`）**、**Excel 表格（`.csv`）** 及 **JSON 备份**。
- **零外部编译依赖**：后端完全使用 Node.js 24 内置 `node:sqlite` 与标准库，运行时容器无需 `node_modules`，完美兼容群晖 / 飞牛 / 绿联 / 威联通（x86_64 与 ARM64）。

---

## NAS Docker 部署教程（标准 Dockerfile 构建）

### 1. 上传源码到 NAS
将本项目根目录所有文件（含 `Dockerfile`、`docker-compose.yml`、`server/`、`src/`、`public/`、`package*.json` 等）上传到 NAS 上的目录，例如：
- 群晖：`/volume1/docker/baby-grow`
- 飞牛 fnOS / 通用 Linux NAS：`/vol1/docker/baby-grow` 或 `~/docker/baby-grow`

*(若通过压缩包上传，可排除本地的 `node_modules` 和 `dist`，`.dockerignore` 也会自动忽略它们。)*

### 2. 构建并启动容器

#### 方式 A：SSH 命令行（推荐）
进入 NAS 上上传好的项目目录，执行：
```bash
docker compose up -d --build
```
查看运行日志确认启动成功：
```bash
docker compose logs -f
```
看到 `[baby-grow-server] listening on http://0.0.0.0:3000` 即表示就绪。

#### 方式 B：NAS 图形界面（群晖 Container Manager / 飞牛 Docker / Portainer）
1. 在 NAS Docker 管理中打开 **「项目 / Compose」** → **「新增」**。
2. 路径选择刚才上传的项目目录，Compose 文件会自动识别 `docker-compose.yml`。
3. 直接点击 **「构建并启动」**（Compose 会按 `Dockerfile` 自动完成前端编译并运行容器）。

### 3. 打开使用
- 局域网访问：`http://你的NAS内网IP:8088`
- 爸爸妈妈两部手机打开同一地址，首页右上角出现绿色 **「已同步」** 胶囊即表示实时同步已生效。

---

## 数据持久化、备份与进阶配置

### 1. 数据存放位置
所有宝宝档案、喂养/尿布/睡眠记录与心得均持久化保存在挂载目录 `./data/baby.db` 中（SQLite WAL 模式）。更新代码重新 `docker compose up -d --build` 时，只要不删除 `./data` 目录，历史记录会完整保留。日常只需定期备份 `./data` 文件夹（或直接在网页「我的」里导出 `.json` / `.docx`）。

### 2. 开启家庭访问口令（强烈建议公网访问时开启）
如果你通过内网穿透或公网域名访问 NAS，建议编辑 `docker-compose.yml`，取消 `ACCESS_PASSCODE` 注释并设置一个口令：
```yaml
environment:
  - ACCESS_PASSCODE=你的家庭口令
```
然后执行 `docker compose up -d` 生效。手机首次打开输入一次口令即可在本机记住。

### 3. 自定义覆盖月龄指南 JSON
可在 NAS 的 `./data/guides/` 目录下放入自定义的 `month-1.json` 等文件，服务端会自动优先返回你自定义的内容，刷新页面即可看到最新指南，无需重新编译镜像。

### 4. HTTPS 反向代理与手机「添加到主屏幕」
手机浏览器要求在 **HTTPS** 环境下才能完整启用 PWA Service Worker 离线缓存和安装弹窗。若通过群晖反向代理、Lucky、Nginx Proxy Manager 或 Caddy 给 `8088` 端口配置 HTTPS 域名，**请务必关闭反代缓存/开启实时流支持**（例如 Nginx 配置中添加 `proxy_buffering off;` 与 `proxy_read_timeout 86400s;`），以确保 SSE 实时推送保持长连接不中断。
