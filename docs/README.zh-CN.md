<h1 align="center">
  <img src="https://raw.githubusercontent.com/MaiwulanjiangMaiming/Project-Manager-X/main/resources/icon.png" alt="Project Manager X Pro Logo" width="104" />
  <br />
  Project Manager X Pro
</h1>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=MaiwulanjiangMaiming.project-manager-x"><img src="https://img.shields.io/badge/VS%20Code-Marketplace-007ACC" alt="VS Code Marketplace" height="20" /></a>
  <a href="https://open-vsx.org/extension/maiwulanjiangmaiming/project-manager-x"><img src="https://img.shields.io/open-vsx/v/maiwulanjiangmaiming/project-manager-x?label=Open%20VSX&amp;color=5B4397" alt="Open VSX version" height="20" /></a>
  <a href="https://github.com/MaiwulanjiangMaiming/Project-Manager-X"><img src="https://img.shields.io/badge/GitHub-Project--Manager--X-181717?logo=github" alt="GitHub repository" height="20" /></a>
  <a href="https://github.com/MaiwulanjiangMaiming/Project-Manager-X/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MITNC--1.0-red.svg" alt="License: MITNC-1.0" height="20" /></a>
</p>

<p align="center"><a href="https://github.com/MaiwulanjiangMaiming/Project-Manager-X/blob/main/README.md">English</a></p>

**在 VS Code 里切换项目，回来时接着上次的位置继续。** 本地文件夹和远程工作区可以放在同一个列表里。你可以跨项目管理任务，也可以在切换前记下打开的文件、光标位置和下一步计划。

![Project Manager X 的两个侧栏页面，左侧是按标签分组的项目，右侧是 NiftiSpy 的任务列表](images/project-manager-tasks.png)

## 保存第一个项目

1. 在 VS Code 1.85 或更高版本中安装 **Project Manager X Pro**。打开项目文件夹，点击活动栏里的 **Project Manager X**。
2. 按 **Ctrl+Alt+S** 保存当前项目。点击 **+ 标签** 创建分组，把项目卡片拖到标签上。
3. 按 **Ctrl+Alt+P** 打开项目切换列表。输入项目名的一部分，按回车打开。

macOS 上用 **⌘+Option+S** 保存项目，**⌘+Option+P** 切换项目。调试期间请在命令面板运行 **Save Project** 或 **Quick Switch Project**。

| 想做什么             | 怎么操作                                                                 |
| -------------------- | ------------------------------------------------------------------------ |
| 搜索项目             | 在侧栏按 **/** 输入关键词，按 **Esc** 清空搜索。                         |
| 在新窗口打开         | 在项目列表用 **↑** 或 **↓** 选中项目，按 **Ctrl+Enter** 或 **⌘+Enter**。 |
| 查看项目详情         | 详细模式下，鼠标移到卡片上，点 **查看详情**。紧凑模式下直接点击卡片。    |
| 调整项目顺序         | 把卡片拖到新位置，列表会切换到自定义排序。                               |
| 一起看所有项目的任务 | 打开 **全局任务**，查看待办或修改截止日期。                              |

## 跟踪一次版本发布

打开 **查看详情 → 任务 → + 新建任务**，设置优先级和截止日期。在 **里程碑** 里创建一个版本目标，勾选要完成的任务。完成任务后，进度会自动更新。

在 **笔记** 里记录决定，在 **更新日志** 里整理版本变化。项目概览会显示任务进度和最近保存的快照。

## 切回项目时，接着上次的位置做

离开已保存的项目之前，在命令面板运行 **Project Manager X: Save Context Snapshot**，写下一句下次要做的事，例如“检查第 12 帧的叠加效果”。

![最近一次快照记录的下一步、活动文件和 Git 分支](images/project-manager-snapshot.png)

重新打开项目后，运行 **Project Manager X: Restore Latest Context Snapshot**。扩展会重新打开仍可访问的文本文件，恢复活动文件的光标位置，保留当前标签页。请另外保存文件修改。快照只记录分支名称，不会切换 Git 分支。

点击 **复制 AI 项目上下文**，可以把项目概况、未完成任务、里程碑和最近记录的分支复制到剪贴板。内容来自项目记录，扩展不会读取源码或调用 AI 服务。粘贴给他人或 AI 助手前，先检查里面的项目和任务信息。

## 在不同环境里使用

- **远程项目**　把 SSH、WSL、开发容器和 Codespaces 项目与本地文件夹一起管理。重新打开远程项目时，需要对应的连接和权限。
- **导入项目**　在命令面板运行 **Import from Project Manager**，选择已检测到的编辑器或 JSON 文件，核对列表后导入。
- **导出项目**　运行 **Export Projects**。默认 JSON 包含项目、标签和任务。完整归档还包含私人笔记、更新日志、里程碑和快照。
- **恢复备份**　运行 **Restore from Backup**，选择配对的项目与元数据备份。恢复前会自动备份当前状态。

[设置与存储](guide.md) · [更新记录](../CHANGELOG.md) · [反馈问题](https://github.com/MaiwulanjiangMaiming/Project-Manager-X/issues)

## 我的其他 VS Code 扩展

| 扩展                                                           | 什么时候用                                             | 安装                                                                                                                                                                      |
| -------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [MatrixSpy](https://github.com/MaiwulanjiangMaiming/MatrixSpy) | 对比两次实验的 MATLAB `.mat` 结果，导出需要的数组。    | [VS Code](https://marketplace.visualstudio.com/items?itemName=MaiwulanjiangMaiming.matrixspy) · [Open VSX](https://open-vsx.org/extension/maiwulanjiangmaiming/matrixspy) |
| [NiftiSpy](https://github.com/MaiwulanjiangMaiming/NiftiSpy)   | 在本地或 Remote-SSH 工作区浏览 NIfTI 和 NumPy 体数据。 | [VS Code](https://marketplace.visualstudio.com/items?itemName=MaiwulanjiangMaiming.niftispy) · [Open VSX](https://open-vsx.org/extension/maiwulanjiangmaiming/niftispy)   |

## 许可

本项目的原创内容采用 [MIT + NO CLAUDE（MITNC-1.0）](https://github.com/the-shop/mitnc/blob/v1.0/LICENSE)。本许可不向 Anthropic、其关联公司及第 2 条所列的其他排除方授予权利。独立用户仍可为自己的用途选择工具。

[此前已授权的版本](https://github.com/MaiwulanjiangMaiming/Project-Manager-X/blob/358ce46d6f9318253977843a4e160c02623dab80/LICENSE)继续适用原许可，第三方组件保留各自的许可。

[许可全文](../LICENSE) · [参与开发](../CONTRIBUTING.md)
