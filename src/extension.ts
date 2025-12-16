import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { AccountManager } from './accountManager';
import { MachineIdManager } from './machineIdManager';
import { BalanceChecker } from './balanceChecker';
import { AutoSwitcher } from './autoSwitcher';
import { ApiUsageTracker } from './apiUsageTracker';
import { AccountTreeProvider } from './views/accountTreeProvider';
import { StatsTreeProvider } from './views/statsTreeProvider';
import { WindsurfPatchService } from './services/windsurfPatchService';
import { WindsurfAutoLoginService } from './services/windsurfAutoLoginService';

let accountManager: AccountManager;
let machineIdManager: MachineIdManager;
let balanceChecker: BalanceChecker;
let autoSwitcher: AutoSwitcher;
let apiUsageTracker: ApiUsageTracker;
let accountTreeProvider: AccountTreeProvider;
let statsTreeProvider: StatsTreeProvider;
let patchService: WindsurfPatchService;
let autoLoginService: WindsurfAutoLoginService;

export function activate(context: vscode.ExtensionContext) {
    console.log('Windsurf Account Manager 已激活');

    // 初始化管理器
    accountManager = new AccountManager(context);
    machineIdManager = new MachineIdManager(context);
    apiUsageTracker = new ApiUsageTracker(context);
    balanceChecker = new BalanceChecker(context, accountManager);
    
    patchService = new WindsurfPatchService(context);
    autoLoginService = new WindsurfAutoLoginService(context, patchService);
    
    autoSwitcher = new AutoSwitcher(context, accountManager, balanceChecker, machineIdManager, autoLoginService);

    // 初始化视图
    accountTreeProvider = new AccountTreeProvider(accountManager);
    statsTreeProvider = new StatsTreeProvider(accountManager, apiUsageTracker);

    // 注册树视图
    vscode.window.registerTreeDataProvider('windsurfAccounts', accountTreeProvider);
    vscode.window.registerTreeDataProvider('windsurfStats', statsTreeProvider);

    // 注册命令
    const commands = [
        // 批量导入账号
        vscode.commands.registerCommand('windsurf.importAccounts', async () => {
            const options: vscode.OpenDialogOptions = {
                canSelectMany: false,
                openLabel: '选择账号文件',
                filters: {
                    '文本文件': ['txt', 'csv'],
                    '所有文件': ['*']
                }
            };

            const fileUri = await vscode.window.showOpenDialog(options);
            if (fileUri && fileUri[0]) {
                try {
                    const content = fs.readFileSync(fileUri[0].fsPath, 'utf-8');
                    const result = await accountManager.importAccounts(content);
                    
                    vscode.window.showInformationMessage(
                        `导入完成: 成功 ${result.success} 个, 失败 ${result.failed} 个, 重复 ${result.duplicates} 个`
                    );
                    
                    accountTreeProvider.refresh();
                    statsTreeProvider.refresh();
                } catch (error) {
                    const errorMessage = error instanceof Error ? error.message : String(error);
                    vscode.window.showErrorMessage(`导入失败: ${errorMessage}`);
                }
            }
        }),

        // 手动输入导入账号
        vscode.commands.registerCommand('windsurf.importAccountsManual', async () => {
            const input = await vscode.window.showInputBox({
                prompt: '输入账号信息（格式：账号;密码，多个账号用换行分隔）',
                placeHolder: 'email@example.com;password123',
                validateInput: (value) => {
                    if (!value.includes(';')) {
                        return '格式错误，请使用 账号;密码 格式';
                    }
                    return null;
                }
            });

            if (input) {
                const result = await accountManager.importAccounts(input);
                vscode.window.showInformationMessage(
                    `导入完成: 成功 ${result.success} 个, 失败 ${result.failed} 个, 重复 ${result.duplicates} 个`
                );
                accountTreeProvider.refresh();
                statsTreeProvider.refresh();
            }
        }),

        // 切换账号
        vscode.commands.registerCommand('windsurf.switchAccount', async () => {
            const accounts = accountManager.getAllAccounts();
            if (accounts.length === 0) {
                vscode.window.showWarningMessage('没有可用账号，请先导入账号');
                return;
            }

            const items = accounts.map(a => ({
                label: a.email,
                description: a.isActive ? '(当前)' : '',
                detail: `余额: ${a.balance?.toFixed(2) || '未知'} | API用量: ${a.apiUsage || 0}`,
                accountId: a.id
            }));

            const selected = await vscode.window.showQuickPick(items, {
                placeHolder: '选择要切换的账号'
            });

            if (selected) {
                await vscode.commands.executeCommand('windsurf.switchToAccount', selected.accountId);
            }
        }),

        // 切换到指定账号（供树视图使用）- 使用真实的 Cascade 切换
        vscode.commands.registerCommand('windsurf.switchToAccount', async (item: any) => {
            console.log('[Extension] switchToAccount 被调用，参数类型:', typeof item, '参数:', item);
            
            // 处理不同类型的参数
            let accountId: string;
            if (typeof item === 'string') {
                // 直接传入 accountId
                accountId = item;
            } else if (item && item.account) {
                // 从树视图传入的 AccountTreeItem
                accountId = item.account.id;
            } else {
                console.error('[Extension] 无效的参数:', item);
                vscode.window.showErrorMessage('无法识别账号信息');
                return;
            }

            const account = accountManager.getAccount(accountId);
            if (!account) {
                console.error('[Extension] 找不到账号:', accountId);
                vscode.window.showErrorMessage('找不到指定的账号');
                return;
            }

            console.log('[Extension] 开始切换到账号:', account.email);

            // 使用新的自动登录服务进行真实切换
            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: `正在切换到账号 ${account.email}...`,
                cancellable: false
            }, async () => {
                try {
                    const result = await autoLoginService.switchAccount(account);
                    
                    if (result.success) {
                        // 更新账号状态和登录信息
                        if (result.apiKey) {
                            console.log(`[Extension] 保存 apiKey: ${result.apiKey.substring(0, 20)}...`);
                            await accountManager.updateAccountLogin(account.id, result.apiKey, result.apiServerUrl);
                        } else {
                            console.log('[Extension] 警告: 切换成功但没有返回 apiKey');
                        }
                        await accountManager.setActiveAccount(account.id);
                        
                        // 刷新所有视图和状态
                        accountTreeProvider.refresh();
                        statsTreeProvider.refresh();
                        
                        // 刷新状态栏（如果 autoSwitcher 存在）
                        if (autoSwitcher) {
                            (autoSwitcher as any).updateStatusBar();
                        }
                        
                        console.log('[Extension] 账号切换成功，状态已同步');
                    } else {
                        console.error('[Extension] 账号切换失败:', result.error);
                        vscode.window.showErrorMessage(result.error || '切换失败');
                    }
                } catch (error) {
                    console.error('[Extension] 账号切换异常:', error);
                    vscode.window.showErrorMessage(`切换失败: ${error}`);
                }
            });
        }),

        // 重置机器码
        vscode.commands.registerCommand('windsurf.resetMachineId', async () => {
            const confirm = await vscode.window.showWarningMessage(
                '确定要重置机器码吗？请确保 Windsurf 已关闭。',
                { modal: true },
                '确定'
            );

            if (confirm === '确定') {
                const result = await machineIdManager.resetMachineId();
                if (result.success) {
                    vscode.window.showInformationMessage(
                        `机器码重置成功！新机器码: ${result.newInfo?.machineId.substring(0, 8)}...`
                    );
                } else {
                    vscode.window.showErrorMessage(result.error || '重置失败');
                }
            }
        }),

        // 查询余额
        vscode.commands.registerCommand('windsurf.checkBalance', async () => {
            console.log('[Extension] windsurf.checkBalance 命令被触发');
            const activeAccount = accountManager.getActiveAccount();
            console.log('[Extension] 活跃账号:', activeAccount?.email || '无');
            if (!activeAccount) {
                vscode.window.showWarningMessage('没有活跃账号');
                return;
            }

            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: '正在查询余额...',
                cancellable: false
            }, async () => {
                const result = await balanceChecker.checkBalance(activeAccount);
                if (result.success) {
                    await accountManager.updateBalance(activeAccount.id, result.balance || 0);
                    vscode.window.showInformationMessage(
                        `账号: ${activeAccount.email}\n余额: ${result.balance?.toFixed(2)}\nAPI用量: ${result.apiUsage}`
                    );
                    accountTreeProvider.refresh();
                    statsTreeProvider.refresh();
                } else {
                    vscode.window.showErrorMessage(result.error || '查询失败');
                }
            });
        }),

        // 批量查询所有账号余额
        vscode.commands.registerCommand('windsurf.checkAllBalances', async () => {
            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: '正在查询所有账号余额...',
                cancellable: false
            }, async () => {
                const results = await balanceChecker.checkAllBalances();
                let successCount = 0;
                let failCount = 0;
                
                results.forEach((result) => {
                    if (!result.error) {
                        successCount++;
                    } else {
                        failCount++;
                    }
                });

                vscode.window.showInformationMessage(
                    `查询完成: 成功 ${successCount} 个, 失败 ${failCount} 个`
                );
                accountTreeProvider.refresh();
                statsTreeProvider.refresh();
            });
        }),

        // 显示 API 使用量统计
        vscode.commands.registerCommand('windsurf.showApiUsage', async () => {
            const stats = apiUsageTracker.getOverallStats();
            const todayStats = apiUsageTracker.getTodayStats();

            const panel = vscode.window.createWebviewPanel(
                'windsurfApiUsage',
                'API 使用量统计',
                vscode.ViewColumn.One,
                { enableScripts: true }
            );

            panel.webview.html = getApiUsageHtml(stats, todayStats);
        }),

        // 显示账号列表
        vscode.commands.registerCommand('windsurf.showAccountList', async () => {
            const accounts = accountManager.getAllAccounts();
            
            const panel = vscode.window.createWebviewPanel(
                'windsurfAccountList',
                '账号列表',
                vscode.ViewColumn.One,
                { enableScripts: true }
            );

            panel.webview.html = getAccountListHtml(accounts);
        }),

        // 开启/关闭自动切换
        vscode.commands.registerCommand('windsurf.autoSwitch', async () => {
            await autoSwitcher.toggle();
        }),

        // 删除账号
        vscode.commands.registerCommand('windsurf.deleteAccount', async (item: any) => {
            console.log('[Extension] deleteAccount 被调用，参数类型:', typeof item, '参数:', item);
            
            // 处理不同类型的参数
            let accountId: string;
            if (typeof item === 'string') {
                // 直接传入 accountId
                accountId = item;
            } else if (item && item.account) {
                // 从树视图传入的 AccountTreeItem
                accountId = item.account.id;
            } else {
                console.error('[Extension] 无效的参数:', item);
                vscode.window.showErrorMessage('无法识别账号信息');
                return;
            }

            const account = accountManager.getAccount(accountId);
            if (!account) {
                console.error('[Extension] 找不到账号:', accountId);
                vscode.window.showErrorMessage('找不到指定的账号');
                return;
            }

            const confirm = await vscode.window.showWarningMessage(
                `确定要删除账号 ${account.email} 吗？`,
                { modal: true },
                '确定'
            );

            if (confirm === '确定') {
                await accountManager.deleteAccount(accountId);
                vscode.window.showInformationMessage(`账号 ${account.email} 已删除`);
                accountTreeProvider.refresh();
                statsTreeProvider.refresh();
            }
        }),

        // 清空所有账号
        vscode.commands.registerCommand('windsurf.clearAllAccounts', async () => {
            const confirm = await vscode.window.showWarningMessage(
                '确定要清空所有账号吗？此操作不可恢复！',
                { modal: true },
                '确定'
            );

            if (confirm === '确定') {
                await accountManager.clearAllAccounts();
                vscode.window.showInformationMessage('所有账号已清空');
                accountTreeProvider.refresh();
                statsTreeProvider.refresh();
            }
        }),

        // 导出使用记录
        vscode.commands.registerCommand('windsurf.exportUsage', async () => {
            const csv = apiUsageTracker.exportToCsv();
            
            const uri = await vscode.window.showSaveDialog({
                defaultUri: vscode.Uri.file('windsurf_usage.csv'),
                filters: {
                    'CSV 文件': ['csv']
                }
            });

            if (uri) {
                fs.writeFileSync(uri.fsPath, csv, 'utf-8');
                vscode.window.showInformationMessage(`使用记录已导出到 ${uri.fsPath}`);
            }
        }),

        // 刷新视图
        vscode.commands.registerCommand('windsurf.refresh', () => {
            accountTreeProvider.refresh();
            statsTreeProvider.refresh();
        }),

        // 手动添加单个账号（Webview 表单）
        vscode.commands.registerCommand('windsurf.addAccountManual', async () => {
            const panel = vscode.window.createWebviewPanel(
                'addAccount',
                '添加账号',
                vscode.ViewColumn.One,
                { enableScripts: true }
            );

            panel.webview.html = getAddAccountFormHtml();

            // 处理表单提交
            panel.webview.onDidReceiveMessage(
                async message => {
                    switch (message.command) {
                        case 'submit':
                            const { email, password } = message;
                            if (email && password) {
                                const content = `${email};${password}`;
                                const result = await accountManager.importAccounts(content);
                                
                                if (result.success > 0) {
                                    vscode.window.showInformationMessage(`账号 ${email} 添加成功！`);
                                    accountTreeProvider.refresh();
                                    statsTreeProvider.refresh();
                                    panel.dispose();
                                } else if (result.duplicates > 0) {
                                    vscode.window.showWarningMessage(`账号 ${email} 已存在！`);
                                } else {
                                    vscode.window.showErrorMessage('添加账号失败，请检查格式');
                                }
                            }
                            break;
                        case 'cancel':
                            panel.dispose();
                            break;
                    }
                },
                undefined,
                context.subscriptions
            );
        }),

        // 查询指定账号余额
        vscode.commands.registerCommand('windsurf.checkAccountBalance', async (treeItemOrId: any) => {
            console.log('[Extension] windsurf.checkAccountBalance 命令被触发, 参数:', treeItemOrId);
            
            // 支持两种调用方式：直接传 accountId 或传 TreeItem
            let accountId: string;
            if (typeof treeItemOrId === 'string') {
                accountId = treeItemOrId;
            } else if (treeItemOrId?.account?.id) {
                accountId = treeItemOrId.account.id;
            } else {
                vscode.window.showWarningMessage('无法获取账号信息');
                return;
            }
            
            const account = accountManager.getAccount(accountId);
            console.log('[Extension] 查询账号:', account?.email || '未找到');
            if (!account) {
                vscode.window.showWarningMessage('未找到账号');
                return;
            }

            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: `正在查询 ${account.email} 的余额...`,
                cancellable: false
            }, async () => {
                const result = await balanceChecker.checkBalance(account);
                if (result.success) {
                    await accountManager.updateBalance(account.id, result.balance || 0);
                    vscode.window.showInformationMessage(
                        `账号: ${account.email}\n余额: ${result.balance?.toFixed(2)}\nAPI用量: ${result.apiUsage}`
                    );
                    accountTreeProvider.refresh();
                    statsTreeProvider.refresh();
                } else {
                    vscode.window.showErrorMessage(`查询失败: ${result.error}`);
                }
            });
        }),

        // 应用 Windsurf 补丁
        vscode.commands.registerCommand('windsurf.applyPatch', async () => {
            const confirm = await vscode.window.showWarningMessage(
                '⚠️ 此操作将修改 Windsurf 核心文件以实现真实的账号切换功能\n\n' +
                '修改内容：\n' +
                '- 在 Windsurf 扩展中注入自定义认证函数\n' +
                '- 允许绕过服务器验证直接切换账号\n' +
                '- 会自动备份原始文件\n\n' +
                '是否继续？',
                { modal: true },
                '应用补丁',
                '取消'
            );

            if (confirm === '应用补丁') {
                await vscode.window.withProgress({
                    location: vscode.ProgressLocation.Notification,
                    title: '正在应用补丁...',
                    cancellable: false
                }, async () => {
                    const result = await patchService.applyPatch();
                    
                    if (result.success) {
                        if (result.needsRestart) {
                            const action = await vscode.window.showInformationMessage(
                                '✅ 补丁应用成功！需要重启 Windsurf 才能生效',
                                '立即重启',
                                '稍后重启'
                            );

                            if (action === '立即重启') {
                                await vscode.commands.executeCommand('workbench.action.reloadWindow');
                            }
                        } else {
                            vscode.window.showInformationMessage('✅ 补丁已应用');
                        }
                    } else {
                        vscode.window.showErrorMessage(`❌ 补丁应用失败: ${result.error}`);
                    }
                });
            }
        }),

        // 检查补丁状态
        vscode.commands.registerCommand('windsurf.checkPatchStatus', async () => {
            const isPatched = await patchService.isPatchApplied();
            
            if (isPatched) {
                vscode.window.showInformationMessage(
                    '✅ Windsurf 补丁已应用\n\n' +
                    '现在可以使用真实的账号切换功能了！\n' +
                    '点击侧边栏的账号即可切换 Cascade 账号。'
                );
            } else {
                const action = await vscode.window.showWarningMessage(
                    '❌ Windsurf 补丁未应用\n\n' +
                    '需要应用补丁才能使用真实的账号切换功能。\n' +
                    '是否现在应用补丁？',
                    '应用补丁',
                    '取消'
                );

                if (action === '应用补丁') {
                    await vscode.commands.executeCommand('windsurf.applyPatch');
                }
            }
        }),

        // 恢复原始文件
        vscode.commands.registerCommand('windsurf.restorePatch', async () => {
            const confirm = await vscode.window.showWarningMessage(
                '确定要恢复 Windsurf 原始文件吗？\n\n' +
                '这将移除补丁，账号切换功能将不可用。',
                { modal: true },
                '确定',
                '取消'
            );

            if (confirm === '确定') {
                const result = await patchService.restorePatch();
                
                if (result.success) {
                    vscode.window.showInformationMessage(
                        '✅ 已恢复原始文件\n\n' +
                        '建议重启 Windsurf 以确保完全生效。'
                    );
                } else {
                    vscode.window.showErrorMessage(`❌ 恢复失败: ${result.error}`);
                }
            }
        }),

        // 搜索 Windsurf 扩展路径
        vscode.commands.registerCommand('windsurf.searchExtensionPath', async () => {
            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: '正在搜索 Windsurf 扩展文件...',
                cancellable: false
            }, async () => {
                const results = patchService.searchExtensionPath();
                
                if (results.length === 0) {
                    vscode.window.showErrorMessage(
                        '❌ 未找到 Windsurf 扩展文件\n\n' +
                        '请确认 Windsurf 已正确安装。'
                    );
                } else {
                    const message = `✅ 找到 ${results.length} 个扩展文件:\n\n` +
                        results.map((p, i) => `${i + 1}. ${p}`).join('\n');
                    
                    vscode.window.showInformationMessage(
                        message,
                        { modal: true }
                    );
                    
                    // 同时输出到控制台
                    console.log('找到的 Windsurf 扩展文件:');
                    results.forEach((p, i) => console.log(`${i + 1}. ${p}`));
                }
            });
        })
    ];

    // 注册所有命令
    commands.forEach(cmd => context.subscriptions.push(cmd));

    // 注册自动切换器销毁
    context.subscriptions.push({
        dispose: () => autoSwitcher.dispose()
    });
}

export function deactivate() {
    if (autoSwitcher) {
        autoSwitcher.dispose();
    }
}

/**
 * 生成 API 使用量统计 HTML
 */
function getApiUsageHtml(
    stats: { totalTokens: number; totalCost: number; requestCount: number; dailyStats: Map<string, { tokens: number; cost: number; count: number }> },
    todayStats: { tokens: number; cost: number; count: number }
): string {
    const dailyData = Array.from(stats.dailyStats.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-30);

    return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: var(--vscode-font-family); padding: 20px; color: var(--vscode-foreground); }
        .stats-card { background: var(--vscode-editor-background); border: 1px solid var(--vscode-panel-border); padding: 15px; margin: 10px 0; border-radius: 5px; }
        .stats-title { font-size: 14px; color: var(--vscode-descriptionForeground); margin-bottom: 5px; }
        .stats-value { font-size: 24px; font-weight: bold; }
        .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { padding: 10px; text-align: left; border-bottom: 1px solid var(--vscode-panel-border); }
        th { background: var(--vscode-editor-background); }
    </style>
</head>
<body>
    <h1>API 使用量统计</h1>
    
    <h2>今日统计</h2>
    <div class="grid">
        <div class="stats-card">
            <div class="stats-title">请求次数</div>
            <div class="stats-value">${todayStats.count}</div>
        </div>
        <div class="stats-card">
            <div class="stats-title">Token 数</div>
            <div class="stats-value">${todayStats.tokens}</div>
        </div>
        <div class="stats-card">
            <div class="stats-title">费用</div>
            <div class="stats-value">$${todayStats.cost.toFixed(4)}</div>
        </div>
    </div>

    <h2>总体统计</h2>
    <div class="grid">
        <div class="stats-card">
            <div class="stats-title">总请求次数</div>
            <div class="stats-value">${stats.requestCount}</div>
        </div>
        <div class="stats-card">
            <div class="stats-title">总 Token 数</div>
            <div class="stats-value">${stats.totalTokens}</div>
        </div>
        <div class="stats-card">
            <div class="stats-title">总费用</div>
            <div class="stats-value">$${stats.totalCost.toFixed(4)}</div>
        </div>
    </div>

    <h2>每日明细（最近30天）</h2>
    <table>
        <tr>
            <th>日期</th>
            <th>请求次数</th>
            <th>Token 数</th>
            <th>费用</th>
        </tr>
        ${dailyData.map(([date, data]) => `
        <tr>
            <td>${date}</td>
            <td>${data.count}</td>
            <td>${data.tokens}</td>
            <td>$${data.cost.toFixed(4)}</td>
        </tr>
        `).join('')}
    </table>
</body>
</html>`;
}

/**
 * 生成添加账号表单 HTML
 */
function getAddAccountFormHtml(): string {
    return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body {
            font-family: var(--vscode-font-family);
            padding: 20px;
            color: var(--vscode-foreground);
            background: var(--vscode-editor-background);
        }
        .form-container {
            max-width: 500px;
            margin: 0 auto;
        }
        h1 {
            color: var(--vscode-foreground);
            margin-bottom: 30px;
        }
        .form-group {
            margin-bottom: 20px;
        }
        label {
            display: block;
            margin-bottom: 8px;
            font-weight: 500;
            color: var(--vscode-foreground);
        }
        input {
            width: 100%;
            padding: 10px;
            border: 1px solid var(--vscode-input-border);
            background: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border-radius: 4px;
            font-size: 14px;
            box-sizing: border-box;
        }
        input:focus {
            outline: none;
            border-color: var(--vscode-focusBorder);
        }
        .button-group {
            display: flex;
            gap: 10px;
            margin-top: 30px;
        }
        button {
            flex: 1;
            padding: 10px 20px;
            border: none;
            border-radius: 4px;
            font-size: 14px;
            cursor: pointer;
            font-weight: 500;
        }
        .btn-primary {
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
        }
        .btn-primary:hover {
            background: var(--vscode-button-hoverBackground);
        }
        .btn-secondary {
            background: var(--vscode-button-secondaryBackground);
            color: var(--vscode-button-secondaryForeground);
        }
        .btn-secondary:hover {
            background: var(--vscode-button-secondaryHoverBackground);
        }
        .help-text {
            font-size: 12px;
            color: var(--vscode-descriptionForeground);
            margin-top: 5px;
        }
        .required {
            color: var(--vscode-errorForeground);
        }
    </style>
</head>
<body>
    <div class="form-container">
        <h1>添加账号</h1>
        <form id="accountForm">
            <div class="form-group">
                <label for="email">
                    邮箱 <span class="required">*</span>
                </label>
                <input 
                    type="email" 
                    id="email" 
                    name="email" 
                    placeholder="example@email.com"
                    required
                    autocomplete="off"
                />
                <div class="help-text">请输入完整的邮箱地址</div>
            </div>
            
            <div class="form-group">
                <label for="password">
                    密码 <span class="required">*</span>
                </label>
                <input 
                    type="password" 
                    id="password" 
                    name="password" 
                    placeholder="请输入密码"
                    required
                    autocomplete="off"
                />
                <div class="help-text">密码将被安全存储</div>
            </div>

            <div class="button-group">
                <button type="submit" class="btn-primary">添加账号</button>
                <button type="button" class="btn-secondary" onclick="cancel()">取消</button>
            </div>
        </form>
    </div>

    <script>
        const vscode = acquireVsCodeApi();

        document.getElementById('accountForm').addEventListener('submit', (e) => {
            e.preventDefault();
            
            const email = document.getElementById('email').value.trim();
            const password = document.getElementById('password').value.trim();

            if (!email || !password) {
                return;
            }

            // 发送消息给扩展
            vscode.postMessage({
                command: 'submit',
                email: email,
                password: password
            });
        });

        function cancel() {
            vscode.postMessage({
                command: 'cancel'
            });
        }

        // 自动聚焦到邮箱输入框
        document.getElementById('email').focus();
    </script>
</body>
</html>`;
}

/**
 * 生成账号列表 HTML
 */
function getAccountListHtml(accounts: Array<{
    id: string;
    email: string;
    balance?: number;
    apiUsage?: number;
    isActive: boolean;
    lastLogin?: Date;
}>): string {
    return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: var(--vscode-font-family); padding: 20px; color: var(--vscode-foreground); }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid var(--vscode-panel-border); }
        th { background: var(--vscode-editor-background); }
        .active { color: var(--vscode-charts-green); font-weight: bold; }
        .badge { display: inline-block; padding: 2px 8px; border-radius: 10px; font-size: 12px; }
        .badge-active { background: var(--vscode-charts-green); color: white; }
    </style>
</head>
<body>
    <h1>账号列表</h1>
    <p>共 ${accounts.length} 个账号</p>
    
    <table>
        <tr>
            <th>状态</th>
            <th>邮箱</th>
            <th>余额</th>
            <th>API用量</th>
            <th>上次登录</th>
        </tr>
        ${accounts.map(account => `
        <tr>
            <td>${account.isActive ? '<span class="badge badge-active">当前</span>' : ''}</td>
            <td class="${account.isActive ? 'active' : ''}">${account.email}</td>
            <td>${account.balance?.toFixed(2) || '未知'}</td>
            <td>${account.apiUsage || 0}</td>
            <td>${account.lastLogin ? new Date(account.lastLogin).toLocaleString() : '从未'}</td>
        </tr>
        `).join('')}
    </table>
</body>
</html>`;
}
