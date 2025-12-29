# Windsurf Account Manager

> 🌊 一个用于管理多个 Windsurf 账号的 VS Code / Windsurf 扩展

<p align="center">
  <a href="#功能特性">功能特性</a> •
  <a href="#安装方法">安装方法</a> •
  <a href="#使用指南">使用指南</a> •
  <a href="#注意事项">注意事项</a> •
  <a href="#开发者指南">开发者指南</a> •
  <a href="#许可证">许可证</a>
</p>

---

## 功能特性

### 🔐 账号管理
- **批量导入账号**：支持从文件批量导入账号（格式：`邮箱----密码`）
- **手动添加账号**：通过界面手动输入邮箱和密码添加账号
- **账号列表展示**：树形视图展示所有账号及其状态
- **删除账号**：支持删除不需要的账号

### 💰 余额查询
- **单账号查询**：查询指定账号的剩余额度
- **实时显示**：在账号详情中显示余额和 API 用量
- **Firebase 认证**：通过 Firebase 获取认证 Token 查询余额

### 🔄 账号切换
- **手动切换**：右键菜单快速切换到指定账号（推荐）
- **补丁系统**：自动应用补丁实现无缝账号切换
- **状态同步**：切换后自动更新登录状态和状态栏
- **自动切换**：⚠️ 实验性功能，默认关闭（不稳定，不建议使用）

### 🛠️ 补丁管理
- **应用补丁**：修改 Windsurf 扩展以支持账号切换
- **恢复原始**：一键恢复 Windsurf 扩展到原始状态
- **自动备份**：应用补丁前自动备份原始文件

### 📊 使用统计
- **API 用量统计**：显示各账号的 API 调用次数
- **余额监控**：实时监控账号余额变化

---

## 安装方法

### 方式一：从源码安装

1. 克隆仓库：
```bash
git clone https://github.com/aixiaoxin123/windsurf-account-manager.git
cd windsurf-account-manager
```

2. 安装依赖：
```bash
npm install
```

3. 编译项目：
```bash
npm run compile
```

4. 在 VS Code / Windsurf 中打开项目，按 `F5` 启动调试

### 方式二：从 GitHub Releases 下载

1. 访问 [GitHub Releases](https://github.com/aixiaoxin123/windsurf-account-manager/releases) 页面

2. 下载最新版本的 `.vsix` 安装包

3. 在 VS Code / Windsurf 中安装：
   - 按 `Ctrl+Shift+P` 打开命令面板
   - 输入 `Extensions: Install from VSIX...`
   - 选择下载的 `.vsix` 文件
   - 重启编辑器

### 方式三：自行打包

如果您想自己打包扩展：

1. **克隆并安装依赖**：
```bash
git clone https://github.com/aixiaoxin123/windsurf-account-manager.git
cd windsurf-account-manager
npm install
```

2. **编译并打包**：
```bash
# 编译 TypeScript 代码
npm run compile

# 打包扩展（项目已配置打包脚本）
npm run package
```

这将生成 `windsurf-account-manager-1.0.0.vsix` 文件。

3. **安装打包好的扩展**：

**方法 1：命令行安装**
```bash
# VS Code
code --install-extension windsurf-account-manager-1.0.0.vsix

# Windsurf（如果支持命令行）
windsurf --install-extension windsurf-account-manager-1.0.0.vsix
```

**方法 2：图形界面安装**
- 打开 VS Code / Windsurf
- 按 `Ctrl+Shift+P` (Windows/Linux) 或 `Cmd+Shift+P` (macOS)
- 输入 `Extensions: Install from VSIX...`
- 选择生成的 `.vsix` 文件
- 重启编辑器

**打包注意事项**：
- ✅ 项目已配置 `npm run package` 脚本，无需手动安装 `vsce`
- ✅ 打包前会自动运行 `npm run compile`（通过 `vscode:prepublish` 钩子）
- ⚠️ 确保 `package.json` 中的版本号正确
- ⚠️ 如果遇到 `LICENSE` 文件警告，可以忽略（已有 LICENSE 文件）
- 💡 打包后的 `.vsix` 文件可以分享给其他人使用
- 💡 可以通过修改 `package.json` 中的 `version` 字段来更新版本号

📖 **详细打包指南**：查看 [PACKAGING.md](./PACKAGING.md) 了解更多打包选项和发布流程

---

## 使用指南

### ⚠️ 使用前准备

**重要：切换账号和查询余额功能需要科学上网！**

- 🌐 确保已连接稳定的代理
- 🔑 需要访问 Firebase 和 Windsurf API
- ⚠️ 网络不稳定可能导致操作失败

### 1. 导入账号

点击侧边栏的 **Windsurf Manager** 图标，然后：

- **批量导入**：点击顶部工具栏的 📁 图标，选择包含账号信息的文件
  - 文件格式：每行一个账号，格式为 `邮箱----密码`
  
- **手动添加**：点击顶部工具栏的 ➕ 图标，输入邮箱和密码

### 2. 应用补丁

首次使用需要应用补丁：

1. 点击顶部工具栏的 🔌 **应用补丁** 按钮
2. 确认应用补丁
3. 重启 Windsurf 使补丁生效

### 3. 切换账号（需要科学上网）

- **方式一**：右键点击账号，选择 **切换到此账号**
- **方式二**：展开账号详情，系统会自动登录
- **注意**：确保代理已连接，否则切换会失败

### 4. 查询余额（需要科学上网）

- 展开账号详情，点击余额行右侧的 🔄 按钮
- 或右键账号选择 **查询余额**
- **注意**：需要访问 Firebase 获取认证 Token

### 5. 恢复原始

如需卸载或恢复 Windsurf 原始状态：

1. 点击顶部工具栏的 🔄 **恢复原始** 按钮
2. 重启 Windsurf

---

## 项目结构

```
auto_windsurf/
├── src/
│   ├── extension.ts          # 扩展入口
│   ├── accountManager.ts     # 账号管理器
│   ├── balanceChecker.ts     # 余额查询器
│   ├── autoSwitcher.ts       # 自动切换器
│   ├── types.ts              # 类型定义
│   ├── services/
│   │   ├── firebaseAuthService.ts    # Firebase 认证服务
│   │   ├── windsurfApiService.ts     # Windsurf API 服务
│   │   ├── windsurfAutoLoginService.ts # 自动登录服务
│   │   └── windsurfPatchService.ts   # 补丁服务
│   └── views/
│       ├── accountTreeProvider.ts    # 账号树视图
│       └── statsTreeProvider.ts      # 统计树视图
├── resources/
│   └── windsurf.svg          # 扩展图标
├── package.json              # 扩展配置
└── README.md                 # 说明文档
```

---

## 技术实现

### 认证流程

1. **Firebase 认证**：使用邮箱密码登录 Firebase 获取 ID Token
2. **Windsurf 注册**：使用 ID Token 调用 Windsurf API 获取 API Key
3. **会话注入**：通过补丁注入的命令将凭据写入 Windsurf

### 补丁原理

补丁通过修改 Windsurf 扩展的 `extension.js` 文件：

1. 注入自定义命令处理器
2. 拦截认证流程
3. 支持外部注入凭据

### 路径检测

扩展会自动检测 Windsurf 安装位置：

**Windows**：
- 优先通过进程路径检测（支持任意安装位置）
- 标准路径：`%LOCALAPPDATA%\Programs\Windsurf`
- 自定义路径：`D:\Windsurf`、`E:\Windsurf` 等
- Server 模式：`%USERPROFILE%\.windsurf-server`

**Linux**：
- Server 模式：`~/.windsurf-server/bin/*`
- 标准路径：`/opt/windsurf`、`/usr/share/windsurf`

**macOS**：
- 标准路径：`/Applications/Windsurf.app`

### API Key 获取

- **优先使用备用 Key**：内置的 Firebase API Key
- **动态获取**：当备用 Key 失效时，自动从官网获取最新 Key

---

## 配置选项

在 VS Code 设置中可配置以下选项：

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| `windsurf.autoSwitchEnabled` | boolean | false | ⚠️ 是否启用自动切换账号（实验性功能，不稳定，建议使用手动切换） |
| `windsurf.autoSwitchInterval` | number | 3600 | 自动切换间隔（秒），仅在启用自动切换时生效 |
| `windsurf.balanceThreshold` | number | 10 | 余额阈值，低于此值时自动切换账号（仅在启用自动切换时生效） |

---

## 注意事项

1. **平台支持**：
   - ✅ **Windows**：完全支持，自动检测安装路径（包括自定义安装位置如 D:\Windsurf）
   - ✅ **Linux**：完全支持，支持标准安装和 Server 模式
   - ✅ **macOS**：完全支持
   
2. **账号切换建议**：
   - ✅ **推荐使用手动切换**：稳定可靠，右键点击账号即可切换
   - ⚠️ **不建议使用自动切换**：实验性功能，可能不稳定，默认已关闭
   - 💡 **状态同步**：切换后会自动更新状态栏和视图

3. **网络要求**：
   - 🌐 **切换账号时需要科学上网**：因为需要访问 Firebase 和 Windsurf API
   - 🔑 **查询余额需要科学上网**：获取 Firebase 认证 Token 和查询余额接口
   - ⚠️ **确保代理稳定**：网络不稳定可能导致切换失败

4. **补丁风险**：应用补丁会修改 Windsurf 扩展文件，请在了解风险后使用

5. **账号安全**：账号信息存储在本地，请妥善保管

6. **版本兼容**：Windsurf 更新后可能需要重新应用补丁

---

## ⚠️ 免责声明

> **本项目仅供学习目的，请勿用于任何商业或非法用途！**

### 声明内容

1. **仅供学习**：本项目的唯一目的是学习 VS Code 扩展开发、TypeScript 编程、API 交互等技术，不鼓励也不支持任何违反服务条款的行为。

2. **禁止滥用**：严禁将本项目用于：
   - 违反 Windsurf/Codeium 服务条款的行为
   - 任何商业目的
   - 任何非法活动

3. **风险自担**：如果您选择使用本项目，您需要自行承担所有风险和后果，包括但不限于账号封禁、服务终止等。

4. **无担保**：本软件按"原样"提供，作者不提供任何形式的担保。

5. **责任免除**：作者不对因使用本软件而产生的任何直接或间接损失负责。

**使用本项目即表示您已阅读并同意以上声明。**

---

## 开发者指南

### 项目结构

```
windsurf-account-manager/
├── src/
│   ├── services/           # 核心服务
│   │   ├── firebaseAuthService.ts      # Firebase 认证
│   │   ├── windsurfApiService.ts       # Windsurf API 调用
│   │   ├── windsurfAutoLoginService.ts # 自动登录服务
│   │   └── windsurfPatchService.ts     # 补丁管理服务
│   ├── views/              # 视图提供者
│   │   ├── accountTreeProvider.ts      # 账号树视图
│   │   └── statsTreeProvider.ts        # 统计树视图
│   ├── accountManager.ts   # 账号管理器
│   ├── apiUsageTracker.ts  # API 使用追踪
│   ├── autoSwitcher.ts     # 自动切换器
│   ├── balanceChecker.ts   # 余额检查器
│   ├── extension.ts        # 扩展入口
│   └── machineIdManager.ts # 机器 ID 管理
├── resources/              # 资源文件
├── .github/workflows/      # GitHub Actions 工作流
│   └── release.yml         # 自动发布 Release
├── package.json            # 扩展配置
└── tsconfig.json           # TypeScript 配置
```

### 可用的 NPM 脚本

```bash
# 编译 TypeScript 代码
npm run compile

# 监听文件变化并自动编译
npm run watch

# 代码检查
npm run lint

# 运行测试
npm run test

# 打包扩展
npm run package
```

### 调试扩展

1. 在 VS Code / Windsurf 中打开项目
2. 按 `F5` 启动调试
3. 这会打开一个新的扩展开发宿主窗口
4. 在新窗口中测试扩展功能
5. 查看调试控制台的日志输出

### 发布新版本

项目已配置 **GitHub Actions 自动发布**，只需更新版本号并推送即可：

1. **更新版本号**：
```bash
# 修改 package.json 中的 version 字段
# 例如: "version": "1.0.4"
```

2. **提交并推送**：
```bash
git add package.json
git commit -m "🔖 chore: 升级版本至 1.0.4"
git push origin main
```

3. **自动发布**：
   - GitHub Actions 检测到版本变化后自动触发
   - 自动编译、打包 VSIX 文件
   - 自动创建 Git 标签 `v1.0.4`
   - 自动创建 GitHub Release 并上传 VSIX 文件

> 💡 查看 [GitHub Actions 工作流](.github/workflows/release.yml) 了解详细配置

### 贡献指南

欢迎提交 Issue 和 Pull Request！

**提交 PR 前请确保**：
- 代码通过 `npm run lint` 检查
- 代码通过 `npm run compile` 编译
- 添加必要的注释和文档
- 测试功能正常工作

---

## 许可证

本项目采用 [MIT License](LICENSE) 开源许可证。

```
MIT License

Copyright (c) 2024

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 开源地址

**GitHub**：https://github.com/aixiaoxin123/windsurf-account-manager

如果本项目对您有帮助，欢迎 Star ⭐

---

## 💬 交流讨论

有问题可以添加作者微信，一起交流讨论：

![微信二维码](https://picgoxiaoxin-1309771418.cos.ap-shanghai.myqcloud.com/xiaoxin/202509251723625.jpeg)

---

## 贡献

欢迎提交 Issue 和 Pull Request！

1. Fork 本仓库
2. 创建特性分支：`git checkout -b feature/amazing-feature`
3. 提交更改：`git commit -m 'Add amazing feature'`
4. 推送分支：`git push origin feature/amazing-feature`
5. 提交 Pull Request

---

## 致谢

- [Windsurf](https://windsurf.com/) - AI 编程助手
- [VS Code](https://code.visualstudio.com/) - 优秀的代码编辑器
- [Firebase](https://firebase.google.com/) - 认证服务

---

## 🛠️ 开发工具

本项目使用 [Windsurf](https://windsurf.com/) AI 编程助手辅助开发。

---

<p align="center">
  <sub>⚠️ 本项目仅供学习研究使用，请勿用于商业或非法目的</sub>
</p>
