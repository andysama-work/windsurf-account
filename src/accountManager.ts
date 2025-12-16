import * as vscode from 'vscode';
import { WindsurfAccount, AccountStats } from './types';
import { v4 as uuidv4 } from 'uuid';

/**
 * 账号管理器 - 负责账号的增删改查和持久化存储
 */
export class AccountManager {
    private accounts: Map<string, WindsurfAccount> = new Map();
    private context: vscode.ExtensionContext;
    private static readonly STORAGE_KEY = 'windsurf.accounts';

    constructor(context: vscode.ExtensionContext) {
        this.context = context;
        this.loadAccounts();
    }

    /**
     * 从存储中加载账号
     */
    private loadAccounts(): void {
        const stored = this.context.globalState.get<WindsurfAccount[]>(AccountManager.STORAGE_KEY, []);
        stored.forEach(account => {
            this.accounts.set(account.id, {
                ...account,
                lastLogin: account.lastLogin ? new Date(account.lastLogin) : undefined,
                createdAt: new Date(account.createdAt)
            });
        });
    }

    /**
     * 保存账号到存储
     */
    private async saveAccounts(): Promise<void> {
        const accountsArray = Array.from(this.accounts.values());
        await this.context.globalState.update(AccountManager.STORAGE_KEY, accountsArray);
    }

    /**
     * 批量导入账号
     * @param content 账号内容，格式：账号;密码（每行一个）
     * @returns 导入成功的账号数量
     */
    async importAccounts(content: string): Promise<{ success: number; failed: number; duplicates: number }> {
        const lines = content.split('\n').filter(line => line.trim());
        let success = 0;
        let failed = 0;
        let duplicates = 0;

        for (const line of lines) {
            const parts = line.trim().split(';');
            if (parts.length >= 2) {
                const email = parts[0].trim();
                const password = parts[1].trim();

                // 检查是否已存在
                const existing = Array.from(this.accounts.values()).find(a => a.email === email);
                if (existing) {
                    duplicates++;
                    continue;
                }

                const account: WindsurfAccount = {
                    id: uuidv4(),
                    email,
                    password,
                    isActive: false,
                    createdAt: new Date()
                };
                this.accounts.set(account.id, account);
                success++;
            } else {
                failed++;
            }
        }

        await this.saveAccounts();
        return { success, failed, duplicates };
    }

    /**
     * 获取所有账号
     */
    getAllAccounts(): WindsurfAccount[] {
        return Array.from(this.accounts.values());
    }

    /**
     * 获取账号
     */
    getAccount(id: string): WindsurfAccount | undefined {
        return this.accounts.get(id);
    }

    /**
     * 获取当前活跃账号
     */
    getActiveAccount(): WindsurfAccount | undefined {
        return Array.from(this.accounts.values()).find(a => a.isActive);
    }

    /**
     * 设置活跃账号
     */
    async setActiveAccount(id: string): Promise<boolean> {
        const account = this.accounts.get(id);
        if (!account) {
            return false;
        }

        // 取消其他账号的活跃状态
        this.accounts.forEach(a => {
            a.isActive = false;
        });

        account.isActive = true;
        account.lastLogin = new Date();
        await this.saveAccounts();
        return true;
    }

    /**
     * 更新账号余额
     */
    async updateBalance(id: string, balance: number): Promise<void> {
        const account = this.accounts.get(id);
        if (account) {
            account.balance = balance;
            await this.saveAccounts();
        }
    }

    /**
     * 更新 API 使用量
     */
    async updateApiUsage(id: string, usage: number): Promise<void> {
        const account = this.accounts.get(id);
        if (account) {
            account.apiUsage = (account.apiUsage || 0) + usage;
            await this.saveAccounts();
        }
    }

    /**
     * 删除账号
     */
    async deleteAccount(id: string): Promise<boolean> {
        const result = this.accounts.delete(id);
        if (result) {
            await this.saveAccounts();
        }
        return result;
    }

    /**
     * 清空所有账号
     */
    async clearAllAccounts(): Promise<void> {
        this.accounts.clear();
        await this.saveAccounts();
    }

    /**
     * 更新账号登录信息
     */
    async updateAccountLogin(id: string, apiKey: string, apiServerUrl?: string): Promise<boolean> {
        const account = this.accounts.get(id);
        if (!account) {
            return false;
        }

        account.apiKey = apiKey;
        account.isLoggedIn = true;
        account.lastLogin = new Date();
        if (apiServerUrl) {
            account.apiServerUrl = apiServerUrl;
        }

        await this.saveAccounts();
        return true;
    }

    /**
     * 获取统计信息
     */
    getStats(): AccountStats {
        const accounts = this.getAllAccounts();
        return {
            totalAccounts: accounts.length,
            activeAccounts: accounts.filter(a => a.isActive).length,
            totalBalance: accounts.reduce((sum, a) => sum + (a.balance || 0), 0),
            totalApiUsage: accounts.reduce((sum, a) => sum + (a.apiUsage || 0), 0),
            dailyUsage: new Map()
        };
    }

    /**
     * 获取下一个可用账号（用于自动切换）
     */
    getNextAvailableAccount(): WindsurfAccount | undefined {
        const accounts = this.getAllAccounts();
        const activeIndex = accounts.findIndex(a => a.isActive);
        
        // 找到余额大于阈值的下一个账号
        const config = vscode.workspace.getConfiguration('windsurf');
        const threshold = config.get<number>('balanceThreshold', 10);

        for (let i = 1; i <= accounts.length; i++) {
            const nextIndex = (activeIndex + i) % accounts.length;
            const account = accounts[nextIndex];
            if ((account.balance || 0) >= threshold) {
                return account;
            }
        }

        return undefined;
    }
}
