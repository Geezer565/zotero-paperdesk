# 构建与发布

使用 Python 3.10+ 和 Node.js 24。构建和单元测试只用标准库。以下命令均在项目根目录执行。

## 验证

```sh
node --test tests/*.test.js
python -m unittest discover -s tests
python build.py
```

本地 XPI 使用保留域名占位，不连接实际的更新源。打包清单由 `build.py` 固定。若要添加运行时文件，同步修改清单。不要发布本地工作目录、浏览器配置或文库。

Windows 可选集成测试需要安装 Zotero。会启动一个临时实例，用自制两页 PDF、临时笔记库和本机回环 HTTP 服务检查模型列表、问答、跳页、追加去重、图像与切换模型。测试代码只注入临时副本。测试输出留在 Git 忽略的 `work/smoke-*` 中，实例退出后可清理相应测试目录。

```powershell
python tests/smoke.py --zotero "C:\Program Files\Zotero\zotero.exe"
```

## 首次公开发布

以下命令需要已获授权的 GitHub CLI 登录。先将 `OWNER` 替换为目标账号或组织，确认公开范围、署名和许可证。只在没有远端的独立仓库中使用新建命令。已有仓库请先核对历史及远端，避免覆盖已有内容。

```sh
git status --short
git ls-files
git show --stat v0.2.0
gh repo create OWNER/zotero-paperdesk --public --source=. --remote=origin --description "Read PDFs in Zotero with your choice of model and save notes to Obsidian."
git push -u origin main
git push origin refs/tags/v0.2.0
```

仓库须允许 GitHub Actions 和工作流的发布权限。推送稳定版本标签时，工作流会核对标签与 `addon/manifest.json` 版本，测试、打包并校验 SHA-256，再从发布任务上传 `paperdesk.xpi`、`updates.json` 和 `SHA256SUMS`。首次发布后在未登录环境验证三个附件可下载，核对清单中的插件 ID、版本、下载链接与哈希，并从下载包试装。完成后可按[中文社区收录说明](community.md)提交。

## 后续版本

更新版本号和变更记录，完成检查并提交，给相应提交打新标签。仅推送准备成为最新正式版的标签，避免并行发布或重推历史版本。打包器只接受与清单一致的 `v主版本.次版本.修订号`。手动复现特定版本时请检出对应标签并运行下列命令，将示例仓库名换成实际名称。

```sh
python build.py --repo OWNER/zotero-paperdesk --tag v0.2.0
```

在线更新由 Zotero 按 [Zotero 10 插件规范](https://www.zotero.org/support/dev/zotero_10_for_developers)检查。发布版的更新地址指向 [GitHub 最新正式版附件](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases)里的清单，清单中的 XPI 地址绑定具体版本。仓库迁移前需考虑旧版本的更新地址。
