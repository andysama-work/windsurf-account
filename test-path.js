const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

console.log('🔍 测试路径查找逻辑...\n');

// 测试进程检测
console.log('📍 步骤 1: 通过进程检测 Windsurf 安装路径\n');
try {
    const command = 'powershell -Command "Get-Process | Where-Object {$_.ProcessName -like \'*windsurf*\'} | Select-Object -First 1 -ExpandProperty Path"';
    const processPath = execSync(command, { encoding: 'utf-8' }).trim();
    
    if (processPath && fs.existsSync(processPath)) {
        const installDir = path.dirname(processPath);
        console.log(`✅ 检测到进程路径: ${processPath}`);
        console.log(`✅ 安装目录: ${installDir}\n`);
        
        const detectedExtPath = path.join(installDir, 'resources', 'app', 'extensions');
        console.log(`检查扩展目录: ${detectedExtPath}`);
        console.log(`存在: ${fs.existsSync(detectedExtPath)}\n`);
        
        if (fs.existsSync(detectedExtPath)) {
            const dirs = fs.readdirSync(detectedExtPath);
            const windsurfDir = dirs.find(dir => 
                dir.startsWith('codeium.windsurf-') || dir === 'windsurf'
            );
            
            if (windsurfDir) {
                const extensionPath = path.join(detectedExtPath, windsurfDir, 'dist', 'extension.js');
                console.log(`✅ 找到 Windsurf 扩展目录: ${windsurfDir}`);
                console.log(`检查文件: ${extensionPath}`);
                
                if (fs.existsSync(extensionPath)) {
                    console.log(`✅ 找到扩展文件！\n`);
                    console.log(`🎉 成功: ${extensionPath}\n`);
                    process.exit(0);
                }
            }
        }
    }
} catch (error) {
    console.log(`⚠️ 进程检测失败: ${error.message}\n`);
}

console.log('📍 步骤 2: 检查 Windsurf Server 模式\n');
const homeDir = os.homedir();
const binPath = path.join(homeDir, '.windsurf-server', 'bin');

console.log(`检查路径: ${binPath}`);
console.log(`存在: ${fs.existsSync(binPath)}\n`);

if (fs.existsSync(binPath)) {
    console.log('📂 扫描 bin 目录下的子目录:\n');
    const subdirs = fs.readdirSync(binPath);
    
    for (const subdir of subdirs) {
        const extensionsPath = path.join(binPath, subdir, 'extensions');
        console.log(`  检查: ${extensionsPath}`);
        
        if (fs.existsSync(extensionsPath)) {
            console.log(`  ✅ 存在！`);
            
            const dirs = fs.readdirSync(extensionsPath);
            const windsurfDir = dirs.find(dir => 
                dir.startsWith('codeium.windsurf-') || dir === 'windsurf'
            );
            
            if (windsurfDir) {
                console.log(`  📁 找到目录: ${windsurfDir}`);
                
                const extensionPath = path.join(extensionsPath, windsurfDir, 'dist', 'extension.js');
                console.log(`  检查文件: ${extensionPath}`);
                
                if (fs.existsSync(extensionPath)) {
                    console.log(`  ✅ 找到扩展文件！`);
                    console.log(`\n🎉 成功: ${extensionPath}\n`);
                    process.exit(0);
                } else {
                    console.log(`  ❌ 文件不存在`);
                }
            } else {
                console.log(`  ❌ 未找到 windsurf 目录`);
                console.log(`  可用目录: ${dirs.join(', ')}`);
            }
        } else {
            console.log(`  ❌ 不存在`);
        }
        console.log('');
    }
}

console.log('❌ 未找到扩展文件\n');
process.exit(1);
