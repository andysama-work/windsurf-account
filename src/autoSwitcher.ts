import * as vscode from 'vscode';
import { AccountManager } from './accountManager';
import { BalanceChecker } from './balanceChecker';
import { MachineIdManager } from './machineIdManager';
import { WindsurfAutoLoginService } from './services/windsurfAutoLoginService';
import { WindsurfAccount } from './types';

/**
 * 自动切换器 - 负责自动切换账号和定时任务
 */
export class AutoSwitcher {
    private accountManager: AccountManager;
    private balanceChecker: BalanceChecker;
    private machineIdManager: MachineIdManager;
    private context: vscode.ExtensionContext;
    private autoLoginService: WindsurfAutoLoginService;
    private switchTimer: NodeJS.Timeout | null = null;
    private isEnabled: boolean = false;
    private statusBarItem: vscode.StatusBarItem;

    constructor(
        context: vscode.ExtensionContext,
        accountManager: AccountManager,
        balanceChecker: BalanceChecker,
        machineIdManager: MachineIdManager,
        autoLoginService: WindsurfAutoLoginService
    ) {
        this.context = context;
        this.accountManager = accountManager;
        this.balanceChecker = balanceChecker;
        this.machineIdManager = machineIdManager;
        this.autoLoginService = autoLoginService;

        // 创建状态栏项
        this.statusBarItem = vscode.window.createStatusBarItem(
            vscode.StatusBarAlignment.Right,
            100
        );
        this.statusBarItem.command = 'windsurf.autoSwitch';
        context.subscriptions.push(this.statusBarItem);

        // 初始化状态
        this.loadState();
        this.updateStatusBar();
    }

    /**
     * 加载保存的状态
     */
    private loadState(): void {
        const config = vscode.workspace.getConfiguration('windsurf');
        // 默认关闭自动切换功能（不稳定）
        this.isEnabled = config.get<boolean>('autoSwitchEnabled', false);
        
        // 如果配置中启用了，但我们想强制关闭，可以取消下面的注释
        // this.isEnabled = false;
        // config.update('autoSwitchEnabled', false, vscode.ConfigurationTarget.Global);
    }

    /**
     * 更新状态栏显示
     */
    public updateStatusBar(): void {
        const activeAccount = this.accountManager.getActiveAccount();
        const accountInfo = activeAccount ? activeAccount.email : '未登录';
        
        if (this.isEnabled) {
            this.statusBarItem.text = `$(sync~spin) Windsurf: ${accountInfo}`;
            this.statusBarItem.tooltip = '自动切换已启用 - 点击关闭';
        } else {
            this.statusBarItem.text = `$(account) Windsurf: ${accountInfo}`;
            this.statusBarItem.tooltip = '自动切换已关闭 - 点击开启';
        }
        
        this.statusBarItem.show();
    }

    /**
     * 切换自动切换状态
     */
    async toggle(): Promise<void> {
        // 如果要启用自动切换，先警告用户
        if (!this.isEnabled) {
            const confirm = await vscode.window.showWarningMessage(
                '⚠️ 自动切换功能目前不稳定，可能导致账号切换失败或其他问题。\n\n建议使用手动切换账号功能。\n\n确定要启用吗？',
                { modal: true },
                '确定启用',
                '取消'
            );
            
            if (confirm !== '确定启用') {
                return;
            }
        }
        
        this.isEnabled = !this.isEnabled;
        
        const config = vscode.workspace.getConfiguration('windsurf');
        await config.update('autoSwitchEnabled', this.isEnabled, vscode.ConfigurationTarget.Global);

        if (this.isEnabled) {
            this.start();
            vscode.window.showWarningMessage('⚠️ Windsurf 自动切换已启用（实验性功能）');
        } else {
            this.stop();
            vscode.window.showInformationMessage('✅ Windsurf 自动切换已关闭');
        }

        this.updateStatusBar();
    }

    /**
     * 启动自动切换
     */
    start(): void {
        if (this.switchTimer) {
            clearInterval(this.switchTimer);
        }

        const config = vscode.workspace.getConfiguration('windsurf');
        const interval = config.get<number>('autoSwitchInterval', 3600) * 1000;

        // 立即检查一次
        this.checkAndSwitch();

        // 设置定时检查
        this.switchTimer = setInterval(() => {
            this.checkAndSwitch();
        }, interval);

        this.isEnabled = true;
    }

    /**
     * 停止自动切换
     */
    stop(): void {
        if (this.switchTimer) {
            clearInterval(this.switchTimer);
            this.switchTimer = null;
        }
        this.isEnabled = false;
    }

    /**
     * 检查并切换账号
     */
    async checkAndSwitch(): Promise<void> {
        const activeAccount = this.accountManager.getActiveAccount();
        
        if (!activeAccount) {
            // 没有活跃账号，尝试激活第一个
            const accounts = this.accountManager.getAllAccounts();
            if (accounts.length > 0) {
                await this.switchToAccount(accounts[0]);
            }
            return;
        }

        // 检查当前账号是否需要切换
        const shouldSwitch = await this.balanceChecker.shouldSwitchAccount(activeAccount);
        
        if (shouldSwitch) {
            const nextAccount = this.accountManager.getNextAvailableAccount();
            if (nextAccount) {
                await this.switchToAccount(nextAccount);
            } else {
                vscode.window.showWarningMessage('所有账号余额都低于阈值，请充值或添加新账号');
            }
        }
    }

    /**
     * 切换到指定账号
     */
    async switchToAccount(account: WindsurfAccount): Promise<boolean> {
        try {
            // 1. 重置机器码
            const resetResult = await this.machineIdManager.resetMachineId();
            if (!resetResult.success) {
                vscode.window.showErrorMessage(`重置机器码失败: ${resetResult.error}`);
                return false;
            }

            // 2. 执行真实的 Windsurf 账号切换（自动登录注入）
            const switchResult = await this.autoLoginService.switchAccount(account);
            if (!switchResult.success) {
                vscode.window.showErrorMessage(switchResult.error || '切换账号失败');
                return false;
            }

            // 3. 设置活跃账号
            await this.accountManager.setActiveAccount(account.id);

            // 4. 更新状态栏
            this.updateStatusBar();

            // 5. 显示通知
            vscode.window.showInformationMessage(
                `已切换到账号: ${account.email}`,
                '查看余额'
            ).then(selection => {
                if (selection === '查看余额') {
                    vscode.commands.executeCommand('windsurf.checkBalance');
                }
            });

            // 6. 记录切换日志
            await this.logSwitch(account);

            return true;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            vscode.window.showErrorMessage(`切换账号失败: ${errorMessage}`);
            return false;
        }
    }

    /**
     * 记录切换日志
     */
    private async logSwitch(account: WindsurfAccount): Promise<void> {
        const logs = this.context.globalState.get<Array<{
            timestamp: string;
            accountId: string;
            email: string;
        }>>('windsurf.switchLogs', []);

        logs.push({
            timestamp: new Date().toISOString(),
            accountId: account.id,
            email: account.email
        });

        // 只保留最近 1000 条记录
        if (logs.length > 1000) {
            logs.splice(0, logs.length - 1000);
        }

        await this.context.globalState.update('windsurf.switchLogs', logs);
    }

    /**
     * 获取切换日志
     */
    getSwitchLogs(): Array<{ timestamp: string; accountId: string; email: string }> {
        return this.context.globalState.get('windsurf.switchLogs', []);
    }

    /**
     * 获取当前状态
     */
    isAutoSwitchEnabled(): boolean {
        return this.isEnabled;
    }

    /**
     * 销毁
     */
    dispose(): void {
        this.stop();
        this.statusBarItem.dispose();
    }
}
