import * as vscode from 'vscode';
import { WindsurfPatchService } from './windsurfPatchService';
import { WindsurfApiService } from './windsurfApiService';
import { WindsurfAccount } from '../types';

/**
 * Windsurf 自动登录服务
 * 实现真正的 Cascade 账号切换
 */
export class WindsurfAutoLoginService {
    private patchService: WindsurfPatchService;
    private readonly CUSTOM_COMMAND = 'windsurf.provideAuthTokenToAuthProviderWithShit';

    constructor(
        private context: vscode.ExtensionContext,
        patchService: WindsurfPatchService
    ) {
        this.patchService = patchService;
    }

    /**
     * 切换到指定账号
     */
    public async switchAccount(account: WindsurfAccount): Promise<{ success: boolean; error?: string; apiKey?: string; apiServerUrl?: string }> {
        try {
            console.log('[AutoLogin] 开始切换账号:', account.email);
            
            // 1. 检查补丁状态
            console.log('[AutoLogin] 检查补丁状态...');
            const isPatched = await this.patchService.isPatchApplied();
            console.log('[AutoLogin] 补丁状态:', isPatched ? '已应用' : '未应用');
            
            if (!isPatched) {
                // 2. 应用补丁
                console.log('[AutoLogin] 开始应用补丁...');
                const patchResult = await this.patchService.applyPatch();
                
                if (!patchResult.success) {
                    return {
                        success: false,
                        error: patchResult.error
                    };
                }

                if (patchResult.needsRestart) {
                    // 提示用户重启
                    const action = await vscode.window.showWarningMessage(
                        '已应用补丁，需要重启 Windsurf 才能生效',
                        '立即重启',
                        '稍后重启'
                    );

                    if (action === '立即重启') {
                        await vscode.commands.executeCommand('workbench.action.reloadWindow');
                    }

                    return {
                        success: false,
                        error: '需要重启 Windsurf'
                    };
                }
            }

            try {
                await this.tryLogout();
            } catch (error) {
                console.log('登出失败或已登出:', error);
            }

            // 4. 获取真实的 API Key（如果没有的话）
            let apiKey = account.apiKey;
            let apiServerUrl = account.apiServerUrl || 'https://server.codeium.com';
            
            if (!apiKey && account.password) {
                // 使用邮箱密码登录获取真实的 API Key
                const loginResult = await WindsurfApiService.loginWithEmailPassword(
                    account.email,
                    account.password
                );
                
                if (!loginResult.success) {
                    return {
                        success: false,
                        error: `登录失败: ${loginResult.error}`
                    };
                }
                
                apiKey = loginResult.apiKey;
                apiServerUrl = loginResult.apiServerUrl || apiServerUrl;
            }
            
            if (!apiKey) {
                return {
                    success: false,
                    error: '账号缺少 apiKey 或密码，无法登录'
                };
            }

            const credentials = {
                apiKey: apiKey,
                name: account.email,
                apiServerUrl: apiServerUrl
            };

            try {
                await vscode.commands.executeCommand(this.CUSTOM_COMMAND, credentials);
                
                // 等待会话更新
                await this.delay(1500);

                vscode.window.showInformationMessage(
                    `✅ 已切换到账号: ${account.email}`
                );

                return { success: true, apiKey: apiKey, apiServerUrl: apiServerUrl };

            } catch (error) {
                // 如果自定义命令不存在，说明补丁未生效
                return {
                    success: false,
                    error: '补丁未生效，请重启 Windsurf 后重试'
                };
            }

        } catch (error) {
            return {
                success: false,
                error: `切换失败: ${error}`
            };
        }
    }


    /**
     * 延迟函数
     */
    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    private async tryLogout(): Promise<void> {
        try {
            const commands = await vscode.commands.getCommands(true);
            const candidates = ['windsurf.logout', 'codeium.signOut'];
            for (const cmd of candidates) {
                if (commands.includes(cmd)) {
                    await vscode.commands.executeCommand(cmd);
                    await this.delay(800);
                    return;
                }
            }
        } catch (e) {
        }
    }

    /**
     * 检查当前登录状态
     */
    public async checkLoginStatus(): Promise<{
        isLoggedIn: boolean;
        currentUser?: string;
    }> {
        try {
            // 尝试获取当前会话
            const session = await vscode.authentication.getSession('codeium', [], { createIfNone: false });
            
            if (session) {
                return {
                    isLoggedIn: true,
                    currentUser: session.account.label
                };
            }

            return { isLoggedIn: false };
        } catch (error) {
            return { isLoggedIn: false };
        }
    }

    /**
     * 登出当前账号
     */
    public async logout(): Promise<{ success: boolean; error?: string }> {
        try {
            await this.tryLogout();
            vscode.window.showInformationMessage('已登出 Windsurf 账号');
            return { success: true };
        } catch (error) {
            return { success: false, error: `登出失败: ${error}` };
        }
    }
}
