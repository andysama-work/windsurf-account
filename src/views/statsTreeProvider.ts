import * as vscode from 'vscode';
import { AccountManager } from '../accountManager';
import { ApiUsageTracker } from '../apiUsageTracker';

/**
 * 统计树视图数据提供者
 */
export class StatsTreeProvider implements vscode.TreeDataProvider<StatsTreeItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<StatsTreeItem | undefined | null | void> = 
        new vscode.EventEmitter<StatsTreeItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<StatsTreeItem | undefined | null | void> = 
        this._onDidChangeTreeData.event;

    private accountManager: AccountManager;
    private apiUsageTracker: ApiUsageTracker;

    constructor(accountManager: AccountManager, apiUsageTracker: ApiUsageTracker) {
        this.accountManager = accountManager;
        this.apiUsageTracker = apiUsageTracker;
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: StatsTreeItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: StatsTreeItem): Thenable<StatsTreeItem[]> {
        if (element) {
            return Promise.resolve([]);
        }
        return Promise.resolve(this.getStatsItems());
    }

    private getStatsItems(): StatsTreeItem[] {
        const items: StatsTreeItem[] = [];
        const accountStats = this.accountManager.getStats();
        const todayStats = this.apiUsageTracker.getTodayStats();
        const overallStats = this.apiUsageTracker.getOverallStats();

        // 账号统计
        items.push(new StatsTreeItem(
            `账号总数: ${accountStats.totalAccounts}`,
            'accounts',
            vscode.TreeItemCollapsibleState.None
        ));

        items.push(new StatsTreeItem(
            `总余额: ${accountStats.totalBalance.toFixed(2)}`,
            'balance',
            vscode.TreeItemCollapsibleState.None
        ));

        // 今日统计
        items.push(new StatsTreeItem(
            `今日请求: ${todayStats.count}`,
            'today-requests',
            vscode.TreeItemCollapsibleState.None
        ));

        items.push(new StatsTreeItem(
            `今日Token: ${todayStats.tokens}`,
            'today-tokens',
            vscode.TreeItemCollapsibleState.None
        ));

        items.push(new StatsTreeItem(
            `今日费用: ${todayStats.cost.toFixed(4)}`,
            'today-cost',
            vscode.TreeItemCollapsibleState.None
        ));

        // 总体统计
        items.push(new StatsTreeItem(
            `总请求数: ${overallStats.requestCount}`,
            'total-requests',
            vscode.TreeItemCollapsibleState.None
        ));

        items.push(new StatsTreeItem(
            `总Token数: ${overallStats.totalTokens}`,
            'total-tokens',
            vscode.TreeItemCollapsibleState.None
        ));

        items.push(new StatsTreeItem(
            `总费用: ${overallStats.totalCost.toFixed(4)}`,
            'total-cost',
            vscode.TreeItemCollapsibleState.None
        ));

        return items;
    }
}

/**
 * 统计树项
 */
export class StatsTreeItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly statsType: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState
    ) {
        super(label, collapsibleState);

        // 根据类型设置图标
        switch (statsType) {
            case 'accounts':
                this.iconPath = new vscode.ThemeIcon('person');
                break;
            case 'balance':
                this.iconPath = new vscode.ThemeIcon('credit-card');
                break;
            case 'today-requests':
            case 'total-requests':
                this.iconPath = new vscode.ThemeIcon('pulse');
                break;
            case 'today-tokens':
            case 'total-tokens':
                this.iconPath = new vscode.ThemeIcon('symbol-number');
                break;
            case 'today-cost':
            case 'total-cost':
                this.iconPath = new vscode.ThemeIcon('graph');
                break;
            default:
                this.iconPath = new vscode.ThemeIcon('info');
        }

        this.contextValue = 'statsItem';
    }
}
