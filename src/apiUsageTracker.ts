import * as vscode from 'vscode';
import { ApiUsageRecord } from './types';

/**
 * API 使用量追踪器 - 负责统计和展示 API 使用量
 */
export class ApiUsageTracker {
    private context: vscode.ExtensionContext;
    private static readonly STORAGE_KEY = 'windsurf.apiUsageRecords';

    constructor(context: vscode.ExtensionContext) {
        this.context = context;
    }

    /**
     * 记录 API 使用
     */
    async recordUsage(record: Omit<ApiUsageRecord, 'timestamp'>): Promise<void> {
        const records = this.getRecords();
        records.push({
            ...record,
            timestamp: new Date()
        });

        // 只保留最近 30 天的记录
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        
        const filteredRecords = records.filter(r => 
            new Date(r.timestamp) > thirtyDaysAgo
        );

        await this.context.globalState.update(ApiUsageTracker.STORAGE_KEY, filteredRecords);
    }

    /**
     * 获取所有记录
     */
    getRecords(): ApiUsageRecord[] {
        const records = this.context.globalState.get<ApiUsageRecord[]>(ApiUsageTracker.STORAGE_KEY, []);
        return records.map(r => ({
            ...r,
            timestamp: new Date(r.timestamp)
        }));
    }

    /**
     * 获取指定账号的使用统计
     */
    getAccountStats(accountId: string): {
        totalTokens: number;
        totalCost: number;
        requestCount: number;
        dailyStats: Map<string, { tokens: number; cost: number; count: number }>;
    } {
        const records = this.getRecords().filter(r => r.accountId === accountId);
        
        const dailyStats = new Map<string, { tokens: number; cost: number; count: number }>();
        let totalTokens = 0;
        let totalCost = 0;

        for (const record of records) {
            totalTokens += record.tokensUsed;
            totalCost += record.cost;

            const dateKey = record.timestamp.toISOString().split('T')[0];
            const existing = dailyStats.get(dateKey) || { tokens: 0, cost: 0, count: 0 };
            dailyStats.set(dateKey, {
                tokens: existing.tokens + record.tokensUsed,
                cost: existing.cost + record.cost,
                count: existing.count + 1
            });
        }

        return {
            totalTokens,
            totalCost,
            requestCount: records.length,
            dailyStats
        };
    }

    /**
     * 获取总体使用统计
     */
    getOverallStats(): {
        totalTokens: number;
        totalCost: number;
        requestCount: number;
        accountStats: Map<string, { tokens: number; cost: number; count: number }>;
        dailyStats: Map<string, { tokens: number; cost: number; count: number }>;
    } {
        const records = this.getRecords();
        
        const accountStats = new Map<string, { tokens: number; cost: number; count: number }>();
        const dailyStats = new Map<string, { tokens: number; cost: number; count: number }>();
        let totalTokens = 0;
        let totalCost = 0;

        for (const record of records) {
            totalTokens += record.tokensUsed;
            totalCost += record.cost;

            // 按账号统计
            const accountExisting = accountStats.get(record.accountId) || { tokens: 0, cost: 0, count: 0 };
            accountStats.set(record.accountId, {
                tokens: accountExisting.tokens + record.tokensUsed,
                cost: accountExisting.cost + record.cost,
                count: accountExisting.count + 1
            });

            // 按日期统计
            const dateKey = record.timestamp.toISOString().split('T')[0];
            const dailyExisting = dailyStats.get(dateKey) || { tokens: 0, cost: 0, count: 0 };
            dailyStats.set(dateKey, {
                tokens: dailyExisting.tokens + record.tokensUsed,
                cost: dailyExisting.cost + record.cost,
                count: dailyExisting.count + 1
            });
        }

        return {
            totalTokens,
            totalCost,
            requestCount: records.length,
            accountStats,
            dailyStats
        };
    }

    /**
     * 获取今日使用统计
     */
    getTodayStats(): { tokens: number; cost: number; count: number } {
        const today = new Date().toISOString().split('T')[0];
        const records = this.getRecords().filter(r => 
            r.timestamp.toISOString().split('T')[0] === today
        );

        return {
            tokens: records.reduce((sum, r) => sum + r.tokensUsed, 0),
            cost: records.reduce((sum, r) => sum + r.cost, 0),
            count: records.length
        };
    }

    /**
     * 清除所有记录
     */
    async clearRecords(): Promise<void> {
        await this.context.globalState.update(ApiUsageTracker.STORAGE_KEY, []);
    }

    /**
     * 导出记录为 CSV
     */
    exportToCsv(): string {
        const records = this.getRecords();
        const headers = ['时间', '账号ID', '端点', 'Token数', '费用'];
        const rows = records.map(r => [
            r.timestamp.toISOString(),
            r.accountId,
            r.endpoint,
            r.tokensUsed.toString(),
            r.cost.toFixed(4)
        ]);

        return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    }
}
