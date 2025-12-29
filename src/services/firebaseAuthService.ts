import axios from 'axios';
import * as https from 'https';
import * as tunnel from 'tunnel';

/**
 * Firebase Auth 服务
 * 用于通过邮箱密码获取 Firebase ID Token
 */
export class FirebaseAuthService {
    // Windsurf 使用的 Firebase API Key（从官方网站动态获取，缓存备用）
    private static readonly FALLBACK_API_KEY = 'AIzaSyDsOl-1XpT5err0Tcnx8FFod1H8gVGIycY';
    private static readonly FIREBASE_AUTH_URL = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword';
    private static cachedApiKey: string | null = null;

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
                console.warn('[FirebaseAuth] 代理配置解析失败:', e);
            }
        }
        return undefined;
    }

    /**
     * 从 Windsurf 网站动态获取 Firebase API Key
     * 仅在备用 Key 失效时调用
     */
    private static async fetchFirebaseApiKeyFromWeb(): Promise<string | null> {
        const httpsAgent = this.getHttpsAgent();
        const config = {
            ...(httpsAgent && { httpsAgent }),
            proxy: false as const,
            timeout: 10000
        };

        // Firebase API Key 正则（精确匹配 39 字符）
        const apiKeyPattern = /AIza[A-Za-z0-9_-]{35,40}/;

        try {
            console.log('[FirebaseAuth] 正在从官网动态获取 API Key...');
            // 获取登录页面的 JS 文件列表
            const pageResp = await axios.get('https://windsurf.com/account/login', config);

            // 提取所有 JS 文件路径（包括 chunks 和其他目录）
            const jsFiles = pageResp.data.match(/\/_next\/static\/[^"'\s]+\.js/g) || [];

            for (const jsPath of jsFiles) {
                try {
                    const jsResp = await axios.get(`https://windsurf.com${jsPath}`, config);

                    // 查找 Firebase API Key 模式
                    const match = jsResp.data.match(apiKeyPattern);
                    if (match) {
                        this.cachedApiKey = match[0];
                        console.log('[FirebaseAuth] 动态获取 API Key 成功:', this.cachedApiKey);
                        return this.cachedApiKey;
                    }
                } catch (e) {
                    // 继续尝试下一个文件
                }
            }
        } catch (error) {
            console.warn('[FirebaseAuth] 动态获取 API Key 失败');
        }

        return null;
    }

    /**
     * 获取当前使用的 API Key（优先使用缓存的动态 Key）
     */
    private static getCurrentApiKey(): string {
        return this.cachedApiKey || this.FALLBACK_API_KEY;
    }

    /**
     * 使用邮箱密码登录 Firebase，获取 ID Token
     */
    public static async signInWithEmailPassword(email: string, password: string): Promise<{
        success: boolean;
        idToken?: string;
        refreshToken?: string;
        error?: string;
    }> {
        const httpsAgent = this.getHttpsAgent();

        // 尝试使用当前 Key 登录（优先备用 Key）
        const tryLogin = async (apiKey: string) => {
            return axios.post(
                `${this.FIREBASE_AUTH_URL}?key=${apiKey}`,
                {
                    email,
                    password,
                    returnSecureToken: true,
                    clientType: 'CLIENT_TYPE_WEB'
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Origin': 'https://windsurf.com'
                    },
                    proxy: false,
                    ...(httpsAgent && { httpsAgent })
                }
            );
        };

        try {
            // 第一次尝试：使用当前 Key（备用 Key 或缓存的动态 Key）
            let apiKey = this.getCurrentApiKey();
            let response;

            try {
                response = await tryLogin(apiKey);
            } catch (firstError: any) {
                // 如果是 API Key 无效，尝试动态获取新 Key
                if (firstError.response?.data?.error?.message === 'API_KEY_INVALID') {
                    console.warn('[FirebaseAuth] 备用 API Key 无效，尝试动态获取...');
                    const newKey = await this.fetchFirebaseApiKeyFromWeb();
                    if (newKey) {
                        apiKey = newKey;
                        response = await tryLogin(apiKey);
                    } else {
                        throw firstError;
                    }
                } else {
                    throw firstError;
                }
            }

            if (response.data.idToken) {
                return {
                    success: true,
                    idToken: response.data.idToken,
                    refreshToken: response.data.refreshToken
                };
            }

            return {
                success: false,
                error: '登录失败：未获取到 ID Token'
            };

        } catch (error: any) {
            let errorMessage = 'Firebase登录失败';

            console.error('[FirebaseAuth] 登录错误:', error.message);
            console.error('[FirebaseAuth] 响应数据:', JSON.stringify(error.response?.data || {}));

            if (error.response?.data?.error?.message) {
                const msg = error.response.data.error.message;
                if (msg === 'EMAIL_NOT_FOUND') {
                    errorMessage = '邮箱不存在';
                } else if (msg === 'INVALID_PASSWORD') {
                    errorMessage = '密码错误';
                } else if (msg === 'USER_DISABLED') {
                    errorMessage = '账号已被禁用';
                } else if (msg.includes('INVALID_LOGIN_CREDENTIALS')) {
                    errorMessage = '邮箱或密码错误';
                } else if (msg === 'API_KEY_INVALID') {
                    errorMessage = 'Firebase API Key 无效（动态获取也失败）';
                } else {
                    errorMessage = `Firebase: ${msg}`;
                }
            } else if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
                errorMessage = '网络连接失败';
            } else if (error.message) {
                errorMessage = `Firebase: ${error.message}`;
            }

            return {
                success: false,
                error: errorMessage
            };
        }
    }

    /**
     * 使用 Refresh Token 刷新 ID Token
     */
    public static async refreshIdToken(refreshToken: string): Promise<{
        success: boolean;
        idToken?: string;
        error?: string;
    }> {
        try {
            const httpsAgent = this.getHttpsAgent();
            const apiKey = this.getCurrentApiKey();
            const response = await axios.post(
                `https://securetoken.googleapis.com/v1/token?key=${apiKey}`,
                {
                    grant_type: 'refresh_token',
                    refresh_token: refreshToken
                },
                {
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    proxy: false,
                    ...(httpsAgent && { httpsAgent })
                }
            );

            if (response.data.id_token) {
                return {
                    success: true,
                    idToken: response.data.id_token
                };
            }

            return {
                success: false,
                error: '刷新 Token 失败'
            };

        } catch (error: any) {
            return {
                success: false,
                error: error.message || '刷新 Token 失败'
            };
        }
    }
}
