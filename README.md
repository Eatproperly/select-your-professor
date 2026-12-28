# 西安工业大学导师选择指导平台 · 本地内测版

由第 10 版前端独立迁出，使用 Python 3.12、FastAPI、SQLAlchemy、Alembic 和 PostgreSQL 16。浏览器和 API 同源。此包不依赖 ChatGPT 登录，不连接原站数据库，不含支付功能。请用测试账号在本地验收。

## 从 Windows 或 Linux 启动

1. 安装 Python 3.12 和带有 Compose v2 的 Docker Desktop 或 Docker Engine，确认 Docker 已启动。解压文件后进入含 start.py 的目录。
2. 首次运行以下命令。管理员用户名可以自行替换。按提示两次输入密码，输入时屏幕不显示字符。

```sh
python start.py --admin guide_admin
```

3. 打开 http://127.0.0.1:8000 ，使用刚创建的管理员账号登录。不要把 127.0.0.1 改成 localhost，写入请求会检查页面来源。
4. 用另一个浏览器或隐私窗口免费注册学生账号。用户名为 3 至 32 位英文字母、数字或下划线，不区分大小写。密码 10 至 128 位，当前无邮件找回功能。请勿复用真实密码。

再次启动用 `python start.py`。关闭用 `docker compose down`。请保留本地的 .env 和数据库卷，不要加 -v。重复启动不会重置已编辑的导师，也不会重复创建管理员。只有在本机终端可以用 `docker compose exec web python -m app.manage create-admin 新用户名` 新建管理员。用户名请用英文或数字。

## 建议验收顺序

- 管理员在“导师管理”中新建一条虚构的测试档案，填写工位与补贴。初始 59 条为公开名单，未附加原站私有培养资料。
- 学生进入导师库。确认基本资料、筛选、对比、三套主题可用，培养详情锁定。切换到个人中心，复制用户编号。
- 管理员进入“会员管理”，按编号查找并点击“免费开通”。也可以让学生提交申请后再通过或驳回。学生刷新身份后查看完整档案。
- 会员提问。管理员回复并整理匿名稿。会员同意后，另一名登录的普通用户只能查看公开问答。撤回同意后刷新，问答应下架。
- 管理员撤销会员权限。原会员可以看自己的历史提问和撤回授权，不能继续发问或请求导师培养详情。
- 主题偏好随账号保存。收藏和对比仍按本机浏览器及用户区分。更换域名不会自动带入旧站本地收藏。

## 开发环境与测试

不用 Docker 也可以运行。准备 Python 3.12 虚拟环境和独立空 PostgreSQL 16 测试库，设置环境变量 DATABASE_URL，格式为 postgresql+psycopg://用户名:密码@127.0.0.1:5432/库名。密码若含特殊字符需 URL 编码。默认 APP_ORIGIN 为 http://127.0.0.1:8000 。

```sh
python -m pip install -r requirements-dev.txt
python -m alembic upgrade head
python -m alembic check
python -m pytest -q
python -m app.manage seed
python -m app.manage create-admin guide_admin
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

在空库执行测试。导入用例遇到已有导师的库会跳过。测试通过后再初始化公开名单。GitHub Actions 测试工作流需要把本目录作为仓库根目录。没有配置自动上线。

## 从旧站迁移导师

正式迁移前保留一份独立备份，重新导出当时的完整记录。本包不附原站私密数据。请在独立空库运行 `python start.py --empty`，不要先 seed。将文件放入 private/mentors.json，内容为 D1 mentors 表逐行导出的 JSON 数组，每行包含 id、profile（JSON 字符串或对象）、version、archived（0 或 1）、updated_at（带时区的时间）。导入时关停测试写入。

```sh
docker compose cp private/mentors.json web:/tmp/mentors.json
docker compose exec -T web python -m app.manage import-mentors /tmp/mentors.json
docker compose exec -T web rm -f /tmp/mentors.json
```

若文件权限不允许容器中的应用用户读取，使用本地 Python 开发环境直接运行 `python -m app.manage import-mentors private/mentors.json`。导入采用一个事务，拒绝非空目标表和重复编号。核对名字、ID、版本、下架状态和培养字段后再考虑切换。旧系统的账号、问答、主题与托管身份绑定，需另行设计身份确认与迁移，不能按用户名自动认领。此版本只演练导师迁移。

## 本地备份与恢复

运行 `python backup.py`，输出在 private/，包含私有资料、密码哈希与会话，须限制访问、加密保管。脚本用 pg_dump 生成自定义格式并通过 pg_restore --list 检查归档目录。请将下面的文件名换成真实备份名，在独立空库演练恢复，避免覆盖运行库。

```sh
docker compose cp private/guide-YYYYMMDDTHHMMSSZ.dump db:/tmp/verify.dump
docker compose exec -T db createdb -U guide guide_verify
docker compose exec -T db pg_restore -U guide --exit-on-error -d guide_verify /tmp/verify.dump
docker compose exec -T db psql -U guide -d guide_verify -c "SELECT count(*) FROM mentors"
docker compose exec -T db rm -f /tmp/verify.dump
```

恢复用于正式服务前要清空恢复库中的 sessions 表，让用户重新登录。升级前先备份，保留对应版本源码和迁移号。持久化数据库与备份请勿提交到代码仓库。

## 验证范围

已在独立 Python 环境和 PostgreSQL 16 验证 10 项集成测试、迁移与备份恢复。已用桌面和手机视口进行浏览器联调。尚未在 Docker 引擎内运行，Compose 配置仅做静态检查。测试依赖使用的 Starlette TestClient 会提示 httpx 兼容性弃用警告。

当前只绑定本机，登录会话有效期为七天。生产部署前还要验证容器、配置域名和 HTTPS、数据库最小权限、可信反向代理及限流、异地定时备份和恢复，以及旧账号与留言迁移。本版内存限流适用于单进程内测，生产环境需要按实际网络配置。未接入支付、云服务器或生产环境。
