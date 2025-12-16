# 📦 打包指南

## 快速开始

### 一键打包
```bash
npm run package
```

这会自动完成以下步骤：
1. 运行 `npm run compile` 编译 TypeScript
2. 使用 `vsce` 打包生成 `.vsix` 文件

---

## 详细步骤

### 1. 准备环境

确保已安装 Node.js 和 npm：
```bash
node --version  # 应该 >= 14.x
npm --version   # 应该 >= 6.x
```

### 2. 安装依赖

```bash
npm install
```

### 3. 编译项目

```bash
npm run compile
```

这会将 `src/` 目录下的 TypeScript 文件编译到 `out/` 目录。

### 4. 打包扩展

```bash
npm run package
```

生成的文件：`windsurf-account-manager-1.0.0.vsix`

---

## 安装打包好的扩展

### 方法 1：命令行安装

```bash
# VS Code
code --install-extension windsurf-account-manager-1.0.0.vsix

# Windsurf
windsurf --install-extension windsurf-account-manager-1.0.0.vsix
```

### 方法 2：图形界面安装

1. 打开 VS Code / Windsurf
2. 按 `Ctrl+Shift+P` (Windows/Linux) 或 `Cmd+Shift+P` (macOS)
3. 输入 `Extensions: Install from VSIX...`
4. 选择 `.vsix` 文件
5. 重启编辑器

---

## 版本管理

### 更新版本号

编辑 `package.json`：
```json
{
  "version": "1.0.1"
}
```

### 版本号规范（语义化版本）

- **主版本号 (Major)**：不兼容的 API 修改
- **次版本号 (Minor)**：向下兼容的功能性新增
- **修订号 (Patch)**：向下兼容的问题修正

示例：
- `1.0.0` → `1.0.1`：修复 bug
- `1.0.1` → `1.1.0`：添加新功能
- `1.1.0` → `2.0.0`：重大更新

---

## 发布流程

### 完整发布步骤

```bash
# 1. 更新版本号（手动编辑 package.json）

# 2. 编译代码
npm run compile

# 3. 运行代码检查
npm run lint

# 4. 打包扩展
npm run package

# 5. 测试安装
code --install-extension windsurf-account-manager-1.0.1.vsix

# 6. 复制到 releases 文件夹
cp windsurf-account-manager-1.0.1.vsix releases/

# 7. 提交到 Git
git add .
git commit -m "Release v1.0.1"
git tag v1.0.1
git push origin main --tags
```

---

## 常见问题

### Q: 打包时提示找不到 vsce？

**A:** 项目已在 `package.json` 中配置了 `vsce`，使用 `npm run package` 即可，无需全局安装。

### Q: 打包时提示缺少 LICENSE 文件？

**A:** 项目已包含 LICENSE 文件，可以忽略此警告。如果仍有问题，确保 LICENSE 文件存在于项目根目录。

### Q: 如何打包不同平台的版本？

**A:** VS Code 扩展是跨平台的，一个 `.vsix` 文件可以在所有平台使用。

### Q: 打包后的文件太大？

**A:** 检查 `.vscodeignore` 文件，确保排除了不必要的文件：
- `node_modules/` 中的开发依赖
- `src/` 源代码（只需要编译后的 `out/`）
- 测试文件
- `.git/` 目录

### Q: 如何验证打包是否成功？

**A:** 
1. 检查生成的 `.vsix` 文件大小（应该在几百 KB 到几 MB）
2. 尝试安装并测试基本功能
3. 查看扩展是否能正常加载

---

## 打包配置

### package.json 相关配置

```json
{
  "scripts": {
    "vscode:prepublish": "npm run compile",  // 打包前自动编译
    "package": "npx @vscode/vsce package"    // 打包命令
  }
}
```

### .vscodeignore 文件

控制哪些文件不会被打包：
```
.vscode/**
.vscode-test/**
src/**
.gitignore
tsconfig.json
**/*.map
**/*.ts
!out/**/*.js
```

---

## 高级选项

### 打包特定版本

```bash
# 打包并指定版本号（会覆盖 package.json）
npx @vscode/vsce package 1.0.1
```

### 预发布版本

```bash
# 打包预发布版本
npx @vscode/vsce package --pre-release
```

### 打包时跳过依赖安装

```bash
# 如果已经安装了依赖
npx @vscode/vsce package --no-dependencies
```

---

## 自动化脚本

### Windows (PowerShell)

创建 `build.ps1`：
```powershell
# 读取版本号
$version = (Get-Content package.json | ConvertFrom-Json).version

# 编译和打包
npm run compile
npm run package

# 复制到 releases
Copy-Item "windsurf-account-manager-$version.vsix" -Destination "releases/"

Write-Host "✅ 打包完成: windsurf-account-manager-$version.vsix"
```

### Linux/macOS (Bash)

创建 `build.sh`：
```bash
#!/bin/bash

# 读取版本号
VERSION=$(node -p "require('./package.json').version")

# 编译和打包
npm run compile
npm run package

# 复制到 releases
cp "windsurf-account-manager-$VERSION.vsix" releases/

echo "✅ 打包完成: windsurf-account-manager-$VERSION.vsix"
```

---

## 参考资料

- [VS Code 扩展发布文档](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)
- [vsce 工具文档](https://github.com/microsoft/vscode-vsce)
- [语义化版本规范](https://semver.org/lang/zh-CN/)
