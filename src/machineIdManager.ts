import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { v4 as uuidv4 } from 'uuid';
import { MachineInfo } from './types';

/**
 * 机器码管理器 - 负责重置和管理机器码
 */
export class MachineIdManager {
    private context: vscode.ExtensionContext;

    constructor(context: vscode.ExtensionContext) {
        this.context = context;
    }

    /**
     * 获取 Windsurf 存储路径
     */
    private getWindsurfStoragePath(): string {
        const platform = os.platform();
        const homeDir = os.homedir();

        switch (platform) {
            case 'win32':
                return path.join(process.env.APPDATA || '', 'Windsurf');
            case 'darwin':
                return path.join(homeDir, 'Library', 'Application Support', 'Windsurf');
            case 'linux':
                return path.join(homeDir, '.config', 'Windsurf');
            default:
                throw new Error(`不支持的操作系统: ${platform}`);
        }
    }

    /**
     * 获取 storage.json 路径
     */
    private getStorageJsonPath(): string {
        return path.join(this.getWindsurfStoragePath(), 'storage.json');
    }

    /**
     * 生成新的机器码
     */
    generateNewMachineId(): MachineInfo {
        return {
            machineId: uuidv4().replace(/-/g, ''),
            deviceId: uuidv4(),
            sqmId: `{${uuidv4().toUpperCase()}}`
        };
    }

    /**
     * 读取当前机器码
     */
    async getCurrentMachineInfo(): Promise<MachineInfo | null> {
        try {
            const storagePath = this.getStorageJsonPath();
            if (!fs.existsSync(storagePath)) {
                return null;
            }

            const content = fs.readFileSync(storagePath, 'utf-8');
            const data = JSON.parse(content);

            return {
                machineId: data['telemetry.machineId'] || '',
                deviceId: data['telemetry.devDeviceId'] || '',
                sqmId: data['telemetry.sqmId'] || ''
            };
        } catch (error) {
            console.error('读取机器码失败:', error);
            return null;
        }
    }

    /**
     * 重置机器码
     */
    async resetMachineId(): Promise<{ success: boolean; newInfo?: MachineInfo; error?: string }> {
        try {
            const storagePath = this.getStorageJsonPath();
            
            // 检查 Windsurf 是否正在运行
            const isRunning = await this.isWindsurfRunning();
            if (isRunning) {
                return {
                    success: false,
                    error: '请先关闭 Windsurf 再重置机器码'
                };
            }

            // 读取现有配置
            let data: Record<string, unknown> = {};
            if (fs.existsSync(storagePath)) {
                const content = fs.readFileSync(storagePath, 'utf-8');
                data = JSON.parse(content);
            }

            // 生成新的机器码
            const newInfo = this.generateNewMachineId();

            // 更新配置
            data['telemetry.machineId'] = newInfo.machineId;
            data['telemetry.devDeviceId'] = newInfo.deviceId;
            data['telemetry.sqmId'] = newInfo.sqmId;

            // 确保目录存在
            const dir = path.dirname(storagePath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }

            // 写入配置
            fs.writeFileSync(storagePath, JSON.stringify(data, null, 2), 'utf-8');

            // 保存重置记录
            await this.saveResetRecord(newInfo);

            return {
                success: true,
                newInfo
            };
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            return {
                success: false,
                error: `重置机器码失败: ${errorMessage}`
            };
        }
    }

    /**
     * 检查 Windsurf 是否正在运行
     */
    private async isWindsurfRunning(): Promise<boolean> {
        return new Promise((resolve) => {
            const { exec } = require('child_process');
            const platform = os.platform();
            
            let command: string;
            if (platform === 'win32') {
                command = 'tasklist /FI "IMAGENAME eq Windsurf.exe" /NH';
            } else if (platform === 'darwin') {
                command = 'pgrep -x Windsurf';
            } else {
                command = 'pgrep -x windsurf';
            }

            exec(command, (error: Error | null, stdout: string) => {
                if (error) {
                    resolve(false);
                    return;
                }
                
                if (platform === 'win32') {
                    resolve(stdout.toLowerCase().includes('windsurf.exe'));
                } else {
                    resolve(stdout.trim().length > 0);
                }
            });
        });
    }

    /**
     * 保存重置记录
     */
    private async saveResetRecord(info: MachineInfo): Promise<void> {
        const records = this.context.globalState.get<Array<{
            timestamp: string;
            machineId: string;
        }>>('windsurf.resetRecords', []);

        records.push({
            timestamp: new Date().toISOString(),
            machineId: info.machineId
        });

        // 只保留最近 100 条记录
        if (records.length > 100) {
            records.splice(0, records.length - 100);
        }

        await this.context.globalState.update('windsurf.resetRecords', records);
    }

    /**
     * 获取重置记录
     */
    getResetRecords(): Array<{ timestamp: string; machineId: string }> {
        return this.context.globalState.get('windsurf.resetRecords', []);
    }
}
