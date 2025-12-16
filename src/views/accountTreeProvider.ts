import * as vscode from 'vscode';
import { AccountManager } from '../accountManager';
import { WindsurfAccount } from '../types';

/**
 * 账号树视图数据提供者
 */
export class AccountTreeProvider implements vscode.TreeDataProvider<AccountTreeItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<AccountTreeItem | undefined | null | void> = 
        new vscode.EventEmitter<AccountTreeItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<AccountTreeItem | undefined | null | void> = 
        this._onDidChangeTreeData.event;

    private accountManager: AccountManager;

    constructor(accountManager: AccountManager) {
        this.accountManager = accountManager;
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: AccountTreeItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: AccountTreeItem): Thenable<AccountTreeItem[]> {
        if (element) {
            // 账号详情
            return Promise.resolve(this.getAccountDetails(element.account));
        } else {
            // 顶层账号列表
            return Promise.resolve(this.getAccountItems());
        }
    }

    private getAccountItems(): AccountTreeItem[] {
        const accounts = this.accountManager.getAllAccounts();
        return accounts.map(account => new AccountTreeItem(
            account,
            vscode.TreeItemCollapsibleState.Collapsed
        ));
    }

    private getAccountDetails(account: WindsurfAccount): AccountTreeItem[] {
        const details: AccountTreeItem[] = [];

        // 余额项，带查询按钮
        details.push(new AccountTreeItem(
            account,
            vscode.TreeItemCollapsibleState.None,
            `余额: ${account.balance?.toFixed(2) || '未知'}`,
            'balance'
        ));

        details.push(new AccountTreeItem(
            account,
            vscode.TreeItemCollapsibleState.None,
            `API用量: ${account.apiUsage || 0}`,
            'detail'
        ));

        if (account.lastLogin) {
            details.push(new AccountTreeItem(
                account,
                vscode.TreeItemCollapsibleState.None,
                `上次登录: ${new Date(account.lastLogin).toLocaleString()}`,
                'detail'
            ));
        }

        return details;
    }
}

/**
 * 账号树项
 */
export class AccountTreeItem extends vscode.TreeItem {
    constructor(
        public readonly account: WindsurfAccount,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState,
        public readonly customLabel?: string,
        public readonly detailType?: 'balance' | 'detail'
    ) {
        super(customLabel || account.email, collapsibleState);

        if (!customLabel) {
            // 主账号项 - 点击只展开/折叠，不触发切换
            const isLoggedIn = account.isLoggedIn || !!account.apiKey;
            
            // 状态描述
            let statusText = '';
            if (account.isActive) {
                statusText = '(当前)';
            } else if (!isLoggedIn) {
                statusText = '(未登录)';
            }
            this.description = statusText;
            
            // 图标：已登录用绿色勾，未登录用灰色人
            if (account.isActive) {
                this.iconPath = new vscode.ThemeIcon('account', new vscode.ThemeColor('charts.green'));
            } else if (isLoggedIn) {
                this.iconPath = new vscode.ThemeIcon('pass', new vscode.ThemeColor('charts.green'));
            } else {
                this.iconPath = new vscode.ThemeIcon('circle-outline');
            }
            
            this.contextValue = 'account';
            this.tooltip = `${account.email}\n状态: ${isLoggedIn ? '已登录' : '未登录'}\n余额: ${account.balance?.toFixed(2) || '未知'}\nAPI用量: ${account.apiUsage || 0}`;
            
            // 不设置 command，点击只触发折叠/展开
        } else {
            // 详情项
            if (detailType === 'balance') {
                // 余额项，带查询按钮
                this.iconPath = new vscode.ThemeIcon('credit-card');
                this.contextValue = 'accountBalance';
            } else {
                this.iconPath = new vscode.ThemeIcon('info');
                this.contextValue = 'accountDetail';
            }
        }
    }
}
