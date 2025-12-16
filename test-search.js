const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

console.log('🔍 测试搜索扩展文件功能\n');

// 1. 测试进程检测
console.log('📍 步骤 1: 进程检测');
try {
    const command = 'powershell -Command "Get-Process | Where-Object {$_.ProcessName -like \'*windsurf*\'} | Select-Object -First 1 -ExpandProperty Path"';
    const processPath = execSync(command, { encoding: 'utf-8' }).trim();
    
    if (processPath && fs.existsSync(processPath)) {
        const installDir = path.dirname(processPath);
        console.log(`✅ 检测到安装目录: ${installDir}\n`);
        
        // 搜索扩展文件
        const searchPath = installDir;
        console.log(`📂 搜索路径: ${searchPath}`);
        
        const results = [];
        findExtensionFiles(searchPath, results, 0, 5);
        
        if (results.length > 0) {
            console.log(`\n✅ 找到 ${results.length} 个扩展文件:`);
            results.forEach((p, i) => console.log(`${i + 1}. ${p}`));
        } else {
            console.log(`\n❌ 未找到扩展文件`);
        }
    } else {
        console.log('❌ 未检测到 Windsurf 进程\n');
    }
} catch (error) {
    console.log(`❌ 进程检测失败: ${error.message}\n`);
}

// 2. 测试常见路径
console.log('\n📍 步骤 2: 搜索常见路径');
const searchPaths = [
    'D:\\Windsurf',
    'E:\\Windsurf',
    'C:\\Program Files\\Windsurf',
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Windsurf')
];

for (const searchPath of searchPaths) {
    if (fs.existsSync(searchPath)) {
        console.log(`\n✅ 找到路径: ${searchPath}`);
        const results = [];
        findExtensionFiles(searchPath, results, 0, 5);
        
        if (results.length > 0) {
            console.log(`找到 ${results.length} 个扩展文件:`);
            results.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));
        }
    } else {
        console.log(`⏭️ 路径不存在: ${searchPath}`);
    }
}

function findExtensionFiles(dir, results, depth, maxDepth) {
    if (depth > maxDepth) {
        return;
    }

    try {
        const items = fs.readdirSync(dir);

        for (const item of items) {
            const fullPath = path.join(dir, item);
            
            try {
                const stat = fs.statSync(fullPath);
                
                if (stat.isDirectory()) {
                    // 如果是 codeium.windsurf-* 或 windsurf 目录，检查是否有 dist/extension.js
                    if (item.startsWith('codeium.windsurf-') || item === 'windsurf') {
                        const extensionPath = path.join(fullPath, 'dist', 'extension.js');
                        if (fs.existsSync(extensionPath)) {
                            console.log(`  ✅ 找到: ${extensionPath}`);
                            results.push(extensionPath);
                        }
                    }
                    // 继续递归搜索
                    findExtensionFiles(fullPath, results, depth + 1, maxDepth);
                }
            } catch (error) {
                continue;
            }
        }
    } catch (error) {
        console.log(`  ❌ 读取目录失败: ${error.message}`);
    }
}

console.log('\n✅ 测试完成');
