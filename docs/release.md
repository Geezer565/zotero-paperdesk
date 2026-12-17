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

## 发布正式版本

以下以初次发布的 0.3.0 为例。先核对目标远端、版本、标签所指的提交和许可。对于自己的分支，请一并修改网站和文档中的下载与在线编辑器地址。这个仓库的 GitHub Pages 从 main 分支根目录部署，编辑器仅引用仓库中的静态文件。

```sh
git status --short
git ls-files
git show --stat v0.3.0
git push -u origin main
git push origin refs/tags/v0.3.0
```

仓库须允许 GitHub Actions 和工作流的发布权限。推送稳定版本标签时，工作流会核对标签与 `addon/manifest.json` 版本，测试、打包并校验 SHA-256，再从发布任务上传 `paperdesk.xpi`、`updates.json` 和 `SHA256SUMS`。首次发布后在未登录环境验证三个附件可下载，核对清单中的插件 ID、版本、下载链接与哈希，并从下载包试装。完成后可按[中文社区收录说明](community.md)提交。

## 后续版本

更新版本号和变更记录，完成检查并提交，给相应提交打新标签。仅推送准备成为最新正式版的标签，避免并行发布或重推历史版本。打包器只接受与清单一致的 `v主版本.次版本.修订号`。手动复现特定版本时请检出对应标签并运行下列命令，将示例仓库名换成实际名称。

```sh
python build.py --repo Geezer565/zotero-paperdesk --tag v0.3.0
```

在线更新由 Zotero 按 [Zotero 10 插件规范](https://www.zotero.org/support/dev/zotero_10_for_developers)检查。发布版的更新地址指向 [GitHub 最新正式版附件](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases)里的清单，清单中的 XPI 地址绑定具体版本。仓库迁移前需考虑旧版本的更新地址。
