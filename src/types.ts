/**
 * Windsurf 账号信息
 */
export interface WindsurfAccount {
    id: string;
    email: string;
    password: string;
    balance?: number;
    apiUsage?: number;
    lastLogin?: Date;
    isActive: boolean;
    isLoggedIn?: boolean;      // 是否已登录（有有效的 apiKey）
    createdAt: Date;
    apiKey?: string;           // Windsurf API Key（用于真实切换）
    apiServerUrl?: string;     // API 服务器地址
}

/**
 * API 使用记录
 */
export interface ApiUsageRecord {
    accountId: string;
    timestamp: Date;
    endpoint: string;
    tokensUsed: number;
    cost: number;
}

/**
 * 账号统计信息
 */
export interface AccountStats {
    totalAccounts: number;
    activeAccounts: number;
    totalBalance: number;
    totalApiUsage: number;
    dailyUsage: Map<string, number>;
}

/**
 * 机器码信息
 */
export interface MachineInfo {
    machineId: string;
    deviceId: string;
    sqmId: string;
}
