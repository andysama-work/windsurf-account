import axios from 'axios';
import * as tunnel from 'tunnel';
import * as https from 'https';
import { FirebaseAuthService } from './firebaseAuthService';

/**
 * Windsurf API 服务
 * 用于调用 Windsurf 的注册/登录 API
 */
export class WindsurfApiService {
    private static readonly REGISTER_API_URL = 'https://register.windsurf.com';
    private static readonly API_SERVER_URL = 'https://server.codeium.com';

    private static getHttpsAgent(): https.Agent | undefined {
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
                console.warn('[WindsurfAPI] 代理配置解析失败:', e);
            }
        }
        return undefined;
    }

    /**
     * 使用 Firebase ID Token 注册/登录 Windsurf，获取 API Key
     */
    public static async registerUser(firebaseIdToken: string): Promise<{
        success: boolean;
        apiKey?: string;
        name?: string;
        apiServerUrl?: string;
        error?: string;
    }> {
        try {
            // Windsurf 使用 Connect RPC 协议，这里用 HTTP 模拟
            const httpsAgent = this.getHttpsAgent();
            const response = await axios.post(
                `${this.REGISTER_API_URL}/exa.seat_management_pb.SeatManagementService/RegisterUser`,
                {
                    firebase_id_token: firebaseIdToken
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Connect-Protocol-Version': '1'
                    },
                    proxy: false,
                    ...(httpsAgent && { httpsAgent })
                }
            );

            // 响应字段可能是 snake_case 或 camelCase
            const apiKey = response.data.api_key || response.data.apiKey;
            const name = response.data.name;
            const apiServerUrl = response.data.api_server_url || response.data.apiServerUrl;
            
            if (apiKey) {
                return {
                    success: true,
                    apiKey: apiKey,
                    name: name,
                    apiServerUrl: apiServerUrl || this.API_SERVER_URL
                };
            }

            return {
                success: false,
                error: '注册失败：未获取到 API Key'
            };

        } catch (error: any) {
            let errorMessage = 'Windsurf注册失败';
            
            console.error('[WindsurfAPI] 注册错误:', error.message);
            console.error('[WindsurfAPI] 响应数据:', JSON.stringify(error.response?.data || {}));
            
            if (error.response?.data?.message) {
                errorMessage = `Windsurf: ${error.response.data.message}`;
            } else if (error.response?.data?.code) {
                errorMessage = `Windsurf: ${error.response.data.code}`;
            } else if (error.message) {
                errorMessage = `Windsurf: ${error.message}`;
            }

            return {
                success: false,
                error: errorMessage
            };
        }
    }

    /**
     * 完整的登录流程：邮箱密码 -> Firebase ID Token -> Windsurf API Key
     */
    public static async loginWithEmailPassword(email: string, password: string): Promise<{
        success: boolean;
        apiKey?: string;
        name?: string;
        apiServerUrl?: string;
        refreshToken?: string;
        error?: string;
    }> {
        // 1. 使用 Firebase Auth 获取 ID Token
        const firebaseResult = await FirebaseAuthService.signInWithEmailPassword(email, password);
        
        if (!firebaseResult.success || !firebaseResult.idToken) {
            return {
                success: false,
                error: firebaseResult.error || 'Firebase 登录失败'
            };
        }

        // 2. 使用 ID Token 调用 Windsurf registerUser API
        const registerResult = await this.registerUser(firebaseResult.idToken);
        
        if (!registerResult.success) {
            return {
                success: false,
                error: registerResult.error || 'Windsurf 注册失败'
            };
        }

        return {
            success: true,
            apiKey: registerResult.apiKey,
            name: registerResult.name || email,
            apiServerUrl: registerResult.apiServerUrl,
            refreshToken: firebaseResult.refreshToken
        };
    }
}
