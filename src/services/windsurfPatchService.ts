import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

/**
 * Windsurf 补丁服务
 * 用于修补 Windsurf 核心扩展，实现无感账号切换
 */
export class WindsurfPatchService {
    private extensionPath: string = '';
    private readonly PATCH_MARKER = 'handleAuthTokenWithShit';
    private readonly CUSTOM_COMMAND = 'windsurf.provideAuthTokenToAuthProviderWithShit';

    constructor(private context: vscode.ExtensionContext) {}

    private static readonly ORIGINAL_HANDLE_AUTH_TOKEN = 'async handleAuthToken(A){const e=await(0,Q.registerUser)(A),{apiKey:t,name:i}=e,o=(0,B.getApiServerUrl)(e.apiServerUrl);if(!t)throw new s.AuthMalformedLanguageServerResponseError("Auth login failure: empty api_key");if(!i)throw new s.AuthMalformedLanguageServerResponseError("Auth login failure: empty name");const r={id:(0,g.v4)(),accessToken:t,account:{label:i,id:i},scopes:[]};return await this.context.secrets.store(u.sessionsSecretKey,JSON.stringify([r])),await this.context.globalState.update("apiServerUrl",o),(0,n.isString)(o)&&!(0,n.isEmpty)(o)&&o!==I.LanguageServerClient.getInstance().apiServerUrl&&await I.LanguageServerClient.getInstance().restart(o),this._sessionChangeEmitter.fire({added:[r],removed:[],changed:[]}),r}';
    private static readonly NEW_HANDLE_AUTH_TOKEN_WITH_SHIT = 'async handleAuthTokenWithShit(A){const{apiKey:t,name:i}=A,o=(0,B.getApiServerUrl)(A.apiServerUrl);if(!t)throw new s.AuthMalformedLanguageServerResponseError("Auth login failure: empty api_key");if(!i)throw new s.AuthMalformedLanguageServerResponseError("Auth login failure: empty name");const r={id:(0,g.v4)(),accessToken:t,account:{label:i,id:i},scopes:[]};return await this.context.secrets.store(u.sessionsSecretKey,JSON.stringify([r])),await this.context.globalState.update("apiServerUrl",o),(0,n.isString)(o)&&!(0,n.isEmpty)(o)&&o!==I.LanguageServerClient.getInstance().apiServerUrl&&await I.LanguageServerClient.getInstance().restart(o),this._sessionChangeEmitter.fire({added:[r],removed:[],changed:[]}),r}';
    private static readonly ORIGINAL_COMMAND_REGISTRATION = 'A.subscriptions.push(s.commands.registerCommand(t.PROVIDE_AUTH_TOKEN_TO_AUTH_PROVIDER,async A=>{try{return{session:await e.handleAuthToken(A),error:void 0}}catch(A){return A instanceof a.WindsurfError?{error:A.errorMetadata}:{error:C.WindsurfExtensionMetadata.getInstance().errorCodes.GENERIC_ERROR}}}),s.commands.registerCommand(t.LOGIN_WITH_REDIRECT,async(A,e)=>await(0,m.getAuthSession)({promptLoginIfNone:!0,shouldRegisterNewUser:A,fromOnboarding:e})),s.commands.registerCommand(t.LOGIN_WITH_AUTH_TOKEN,()=>{e.provideAuthToken()}),s.commands.registerCommand(t.CANCEL_LOGIN,()=>{w.WindsurfAuthProvider.getInstance().forceCancellation()}),s.commands.registerCommand(t.LOGOUT,async()=>{const A=w.WindsurfAuthProvider.getInstance(),e=await A.getSessions();e.length>0&&await A.removeSession(e[0].id)})),';
    private static readonly NEW_COMMAND_REGISTRATION = 'A.subscriptions.push(s.commands.registerCommand("windsurf.provideAuthTokenToAuthProviderWithShit",async A=>{try{return{session:await e.handleAuthTokenWithShit(A),error:void 0}}catch(A){return A instanceof a.WindsurfError?{error:A.errorMetadata}:{error:C.WindsurfExtensionMetadata.getInstance().errorCodes.GENERIC_ERROR}}})),';

    /**
     * 获取 Windsurf 扩展路径
     */
    private getWindsurfExtensionPath(): string {
        const platform = os.platform();
        let basePaths: string[] = [];

        if (platform === 'win32') {
            basePaths = [
                path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Windsurf', 'resources', 'app', 'extensions')
            ];
        } else if (platform === 'darwin') {
            basePaths = [
                '/Applications/Windsurf.app/Contents/Resources/app/extensions'
            ];
        } else {
            // Linux: 尝试多个可能的路径
            const homeDir = os.homedir();
            
            // 首先尝试 Windsurf Server 模式（扫描 bin 目录）
            const binPath = path.join(homeDir, '.windsurf-server', 'bin');
            if (fs.existsSync(binPath)) {
                try {
                    const subdirs = fs.readdirSync(binPath);
                    for (const subdir of subdirs) {
                        const extensionsPath = path.join(binPath, subdir, 'extensions');
                        const result = this.tryFindExtension(extensionsPath);
                        if (result) {
                            return result;
                        }
                    }
                } catch (error) {
                    // 继续尝试其他路径
                }
            }
            
            // 其他可能的路径
            basePaths = [
                path.join(homeDir, '.windsurf-server', 'extensions'),
                path.join(homeDir, '.windsurf-server', 'bin', 'codeium-cloud-workbench', 'resources', 'app', 'extensions'),
                path.join(homeDir, '.windsurf-server', 'resources', 'app', 'extensions'),
                path.join(homeDir, '.windsurf', 'resources', 'app', 'extensions'),
                '/opt/windsurf/resources/app/extensions',
                '/usr/share/windsurf/resources/app/extensions'
            ];
        }

        // 尝试所有可能的路径
        for (const basePath of basePaths) {
            try {
                const result = this.tryFindExtension(basePath);
                if (result) {
                    return result;
                }
            } catch (error) {
                continue;
            }
        }

        // 如果都没找到，抛出详细错误
        throw new Error(
            `未找到 Windsurf 扩展文件。已尝试以下路径:\n${basePaths.join('\n')}\n\n` +
            `请手动查找 extension.js 文件位置，然后报告路径。`
        );
    }

    /**
     * 尝试在指定路径查找扩展
     */
    private tryFindExtension(basePath: string): string | null {
        try {
            if (!fs.existsSync(basePath)) {
                return null;
            }

            const dirs = fs.readdirSync(basePath);
            
            // 查找 codeium.windsurf-* 或 windsurf 目录
            const windsurfDir = dirs.find(dir => 
                dir.startsWith('codeium.windsurf-') || dir === 'windsurf'
            );
            
            if (!windsurfDir) {
                return null;
            }

            const extensionPath = path.join(basePath, windsurfDir, 'dist', 'extension.js');
            
            if (fs.existsSync(extensionPath)) {
                console.log(`找到 Windsurf 扩展: ${extensionPath}`);
                return extensionPath;
            }

            return null;
        } catch (error) {
            return null;
        }
    }

    /**
     * 检查是否已应用补丁
     */
    public async isPatchApplied(): Promise<boolean> {
        try {
            this.extensionPath = this.getWindsurfExtensionPath();
            const content = fs.readFileSync(this.extensionPath, 'utf-8');
            
            return content.includes(this.PATCH_MARKER) &&
                   content.includes(this.CUSTOM_COMMAND);
        } catch (error) {
            console.error('检查补丁状态失败:', error);
            return false;
        }
    }

    /**
     * 应用补丁
     */
    public async applyPatch(): Promise<{ success: boolean; error?: string; needsRestart?: boolean }> {
        try {
            this.extensionPath = this.getWindsurfExtensionPath();

            try {
                fs.accessSync(this.extensionPath, fs.constants.W_OK);
            } catch {
                return { success: false, error: '没有文件写入权限' };
            }

            let content = fs.readFileSync(this.extensionPath, 'utf-8');
            const alreadyPatched = content.includes(this.PATCH_MARKER) && content.includes(this.CUSTOM_COMMAND);

            const backupPath = `${this.extensionPath}.backup`;
            if (!fs.existsSync(backupPath)) {
                fs.copyFileSync(this.extensionPath, backupPath);
            }

            let modified = false;

            if (!alreadyPatched) {
                const handleIdx = content.indexOf(WindsurfPatchService.ORIGINAL_HANDLE_AUTH_TOKEN);
                if (handleIdx !== -1) {
                    const insertPos1 = handleIdx + WindsurfPatchService.ORIGINAL_HANDLE_AUTH_TOKEN.length;
                    content = content.substring(0, insertPos1) +
                             WindsurfPatchService.NEW_HANDLE_AUTH_TOKEN_WITH_SHIT +
                             content.substring(insertPos1);
                    modified = true;
                } else {
                    const patchCode = WindsurfPatchService.NEW_HANDLE_AUTH_TOKEN_WITH_SHIT;
                    content = this.injectPatch(content, patchCode);
                    modified = true;
                }

                const cmdIdx = content.indexOf(WindsurfPatchService.ORIGINAL_COMMAND_REGISTRATION);
                if (cmdIdx !== -1) {
                    const insertPos2 = cmdIdx + WindsurfPatchService.ORIGINAL_COMMAND_REGISTRATION.length;
                    content = content.substring(0, insertPos2) +
                             WindsurfPatchService.NEW_COMMAND_REGISTRATION +
                             content.substring(insertPos2);
                    modified = true;
                } else {
                    return { success: false, error: '无法定位 Windsurf 命令注册位置，当前版本不兼容' };
                }
            }

            if (!modified) {
            }

            // 修改 unleash backupPath 为用户特定目录，并确保目录存在
            // 原始: l=(0,i.tmpdir)()
            // 修改为: l=(()=>{const p=(0,i.tmpdir)()+"/windsurf-"+((process.env.USER||process.env.USERNAME)||"unknown");try{require("fs").mkdirSync(p,{recursive:true})}catch(e){}return p})()
            const beforeReplace = content;
            const userSpecificPath = '(()=>{const p=(0,i.tmpdir)()+"/windsurf-"+((process.env.USER||process.env.USERNAME)||"unknown");try{require("fs").mkdirSync(p,{recursive:true})}catch(e){}return p})()';
            content = content.split('l=(0,i.tmpdir)()').join('l=' + userSpecificPath);
            
            if (content !== beforeReplace) {
                modified = true;
                console.log('[WindsurfPatch] 已修改 unleash backupPath 为用户特定目录');
            }
            fs.writeFileSync(this.extensionPath, content, 'utf-8');

            const verify = fs.readFileSync(this.extensionPath, 'utf-8');
            if (verify.includes(this.PATCH_MARKER) && verify.includes(this.CUSTOM_COMMAND)) {
                return { success: true, needsRestart: true };
            }

            return { success: false, error: '补丁验证失败' };

        } catch (error) {
            return { success: false, error: `应用补丁失败: ${error}` };
        }
    }

    private generatePatchCode(): string {
        return `
async handleAuthTokenWithShit(A){const{apiKey:t,name:i,apiServerUrl:n}=A;const r=this.authProvider.onDidChangeSessions(()=>{r.dispose()});await this.secretStorage.store("codeium-user",JSON.stringify({api_key:t,name:i}));if(n){await this.secretStorage.store("codeium-api-server-url",n)}this._onDidChangeSessionsEmitter.fire({added:[],removed:[],changed:[]});return{apiKey:t,name:i}}`;
    }

    private injectPatch(content: string, patchCode: string): string {
        const marker = 'async handleAuthToken(';
        const index = content.indexOf(marker);
        
        if (index === -1) {
            throw new Error('未找到注入点');
        }

        let braceCount = 0;
        let i = content.indexOf('{', index);
        let endIndex = i;

        for (; i < content.length; i++) {
            if (content[i] === '{') braceCount++;
            if (content[i] === '}') braceCount--;
            if (braceCount === 0) {
                endIndex = i + 1;
                break;
            }
        }

        return content.slice(0, endIndex) + patchCode + content.slice(endIndex);
    }

    public async restorePatch(): Promise<{ success: boolean; error?: string }> {
        try {
            this.extensionPath = this.getWindsurfExtensionPath();
            const backupPath = `${this.extensionPath}.backup`;

            if (!fs.existsSync(backupPath)) {
                return { success: false, error: '备份文件不存在' };
            }

            fs.copyFileSync(backupPath, this.extensionPath);
            return { success: true };
        } catch (error) {
            return { success: false, error: `恢复失败: ${error}` };
        }
    }

    /**
     * 搜索 Windsurf 扩展文件
     */
    public searchExtensionPath(): string[] {
        const results: string[] = [];
        const homeDir = os.homedir();
        
        // 搜索路径
        const searchPaths = [
            path.join(homeDir, '.windsurf-server'),
            path.join(homeDir, '.windsurf'),
            path.join(homeDir, '.vscode-server'),
            '/opt',
            '/usr/share'
        ];

        for (const searchPath of searchPaths) {
            try {
                if (!fs.existsSync(searchPath)) {
                    continue;
                }

                // 递归搜索 extension.js
                this.findExtensionFiles(searchPath, results, 0, 5);
            } catch (error) {
                continue;
            }
        }

        return results;
    }

    private findExtensionFiles(dir: string, results: string[], depth: number, maxDepth: number): void {
        if (depth > maxDepth) {
            return;
        }

        try {
            const items = fs.readdirSync(dir);

            for (const item of items) {
                const fullPath = path.join(dir, item);
                
                try {
                    const stat = fs.statSync(fullPath);
                    
                    if (stat.isDirectory()) {
                        // 如果是 codeium.windsurf-* 或 windsurf 目录，检查是否有 dist/extension.js
                        if (item.startsWith('codeium.windsurf-') || item === 'windsurf') {
                            const extensionPath = path.join(fullPath, 'dist', 'extension.js');
                            if (fs.existsSync(extensionPath)) {
                                results.push(extensionPath);
                            }
                        }
                        // 继续递归搜索
                        this.findExtensionFiles(fullPath, results, depth + 1, maxDepth);
                    }
                } catch (error) {
                    continue;
                }
            }
        } catch (error) {
            return;
        }
    }
}
