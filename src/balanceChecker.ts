import * as vscode from 'vscode';
import axios from 'axios';
import * as tunnel from 'tunnel';
import * as https from 'https';
import { WindsurfAccount } from './types';
import { AccountManager } from './accountManager';
import { FirebaseAuthService } from './services/firebaseAuthService';

/**
 * 余额查询器 - 负责查询账号余额和 API 使用量
 */
export class BalanceChecker {
    private accountManager: AccountManager;
    private context: vscode.ExtensionContext;

    // Windsurf API 端点
    private static readonly REGISTER_API_URL = 'https://register.windsurf.com';
    private static readonly API_SERVER_URL = 'https://server.codeium.com';

    constructor(context: vscode.ExtensionContext, accountManager: AccountManager) {
        this.context = context;
        this.accountManager = accountManager;
    }

    private getHttpsAgent(): https.Agent | undefined {
        const proxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY;
        if (proxyUrl) {
            try {
                const proxyParsed = new URL(proxyUrl);
                return tunnel.httpsOverHttp({
                    proxy: {
                        host: proxyParsed.hostname,
                        port: parseInt(proxyParsed.port) || 8080,
                        proxyAuth: proxyParsed.username ? `${proxyParsed.username}:${proxyParsed.password}` : undefined
                    }
                }) as unknown as https.Agent;
            } catch (e) {
                console.warn('[BalanceChecker] 代理配置解析失败:', e);
            }
        }
        return undefined;
    }

    /**
     * 查询单个账号余额
     * 使用 Windsurf 的 GetUserStatus API
     */
    async checkBalance(account: WindsurfAccount): Promise<{
        success: boolean;
        balance?: number;
        apiUsage?: number;
        error?: string;
    }> {
        try {
            console.log(`[BalanceChecker] 开始查询账号: ${account.email}`);
            
            // 需要密码来获取 Firebase ID Token
            if (!account.password) {
                console.log('[BalanceChecker] 账号缺少密码，无法查询余额');
                return {
                    success: false,
                    error: '账号缺少密码，无法查询余额'
                };
            }

            // 使用 Firebase 登录获取 ID Token
            console.log('[BalanceChecker] 正在获取 Firebase ID Token...');
            const firebaseResult = await FirebaseAuthService.signInWithEmailPassword(
                account.email,
                account.password
            );
            
            if (!firebaseResult.success || !firebaseResult.idToken) {
                console.error('[BalanceChecker] Firebase 登录失败:', firebaseResult.error);
                return {
                    success: false,
                    error: `Firebase 登录失败: ${firebaseResult.error}`
                };
            }
            
            console.log('[BalanceChecker] Firebase 登录成功，获取到 ID Token');

            const httpsAgent = this.getHttpsAgent();
            console.log(`[BalanceChecker] 发送请求到: ${BalanceChecker.API_SERVER_URL}`);
            
            // 调用 Windsurf GetCurrentUser API 获取用户信息和余额
            // 使用 Firebase ID Token 作为 auth_token
            const response = await axios.post(
                `${BalanceChecker.API_SERVER_URL}/exa.seat_management_pb.SeatManagementService/GetCurrentUser`,
                {
                    auth_token: firebaseResult.idToken,
                    include_subscription: true
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Connect-Protocol-Version': '1'
                    },
                    proxy: false,
                    timeout: 15000,
                    ...(httpsAgent && { httpsAgent })
                }
            );

            if (response.status === 200 && response.data) {
                const data = response.data;
                const user = data.user || {};
                const team = data.team || {};
                const planInfo = data.planInfo || {};
                
                // 从 planInfo 获取每月可用额度
                const monthlyPromptCredits = Number(planInfo.monthlyPromptCredits ?? planInfo.monthly_prompt_credits ?? 0);
                const monthlyFlowCredits = Number(planInfo.monthlyFlowCredits ?? planInfo.monthly_flow_credits ?? 0);
                
                // 从 team 获取已用额度
                const usedPromptCredits = Number(team.usedPromptCredits ?? team.used_prompt_credits ?? 0);
                const usedFlowCredits = Number(team.usedFlowCredits ?? team.used_flow_credits ?? 0);
                
                const name = user.name || user.email || '未知';
                
                // 计算剩余额度（官方显示的是 Flow Credits 的剩余数量，除以 100 显示）
                // Flow Credits: 20000 - usedFlowCredits
                // Prompt Credits: 10000 - usedPromptCredits
                const remainingPrompt = monthlyPromptCredits - usedPromptCredits;
                const remainingFlow = monthlyFlowCredits - usedFlowCredits;
                
                // 官方显示的余额是 Flow Credits 剩余 / 100（因为每次使用约 100-300 credits）
                // 或者是按照某种换算显示
                // 这里显示原始的剩余 credits
                const totalUsed = usedPromptCredits + usedFlowCredits;
                
                // 官方显示的余额是 Prompt Credits 剩余 / 100
                const displayBalance = Math.floor(remainingPrompt / 100);
                
                console.log(`[BalanceChecker] 用户: ${name}`);
                console.log(`[BalanceChecker] Prompt Credits: ${remainingPrompt}/${monthlyPromptCredits} (已用: ${usedPromptCredits})`);
                console.log(`[BalanceChecker] Flow Credits: ${remainingFlow}/${monthlyFlowCredits} (已用: ${usedFlowCredits})`);
                console.log(`[BalanceChecker] 显示余额: ${displayBalance} (${remainingPrompt}/100)`);
                
                return {
                    success: true,
                    balance: displayBalance,
                    apiUsage: totalUsed
                };
            }

            return {
                success: false,
                error: `API 返回错误: ${response.status}`
            };
        } catch (error: any) {
            console.error('[BalanceChecker] 查询余额失败:', error.message);
            console.error('[BalanceChecker] 响应数据:', JSON.stringify(error.response?.data || {}));
            
            const errorMessage = error.response?.data?.message || error.message || String(error);
            return {
                success: false,
                error: `查询失败: ${errorMessage}`
            };
        }
    }

    /**
     * 批量查询所有账号余额
     */
    async checkAllBalances(): Promise<Map<string, { balance: number; apiUsage: number; error?: string }>> {
        const results = new Map<string, { balance: number; apiUsage: number; error?: string }>();
        const accounts = this.accountManager.getAllAccounts();

        for (const account of accounts) {
            const result = await this.checkBalance(account);
            if (result.success) {
                results.set(account.id, {
                    balance: result.balance || 0,
                    apiUsage: result.apiUsage || 0
                });
                // 更新账号信息
                await this.accountManager.updateBalance(account.id, result.balance || 0);
            } else {
                results.set(account.id, {
                    balance: account.balance || 0,
                    apiUsage: account.apiUsage || 0,
                    error: result.error
                });
            }
        }

        return results;
    }


    /**
     * 检查账号是否需要切换（余额低于阈值）
     */
    async shouldSwitchAccount(account: WindsurfAccount): Promise<boolean> {
        const config = vscode.workspace.getConfiguration('windsurf');
        const threshold = config.get<number>('balanceThreshold', 10);

        const result = await this.checkBalance(account);
        if (result.success && result.balance !== undefined) {
            return result.balance < threshold;
        }

        return false;
    }
}
