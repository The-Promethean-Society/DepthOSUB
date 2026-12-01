/**
 * DepthOS OpenClaw (ClawdBot) Worker Fabric
 * Interfaces DepthOS with OpenClaw's autonomous background worker runtime.
 */

import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export interface OpenClawStatus {
    installed: boolean;
    cliPath: string;
    gatewayStatus: string;
    activeSessions: number;
}

export class OpenClawBridge {
    private cliPath = "/opt/homebrew/bin/openclaw";

    /**
     * Inspect OpenClaw daemon and CLI state
     */
    public async getStatus(): Promise<OpenClawStatus> {
        try {
            const { stdout } = await execAsync(`${this.cliPath} status`, { timeout: 5000 });
            const isInstalled = true;
            const hasGatewayRunning = !stdout.includes("unreachable");
            const sessionMatch = stdout.match(/(\d+)\s+active/);
            const activeSessions = sessionMatch ? parseInt(sessionMatch[1], 10) : 0;

            return {
                installed: isInstalled,
                cliPath: this.cliPath,
                gatewayStatus: hasGatewayRunning ? "ONLINE" : "OFFLINE_LOCAL",
                activeSessions
            };
        } catch {
            return {
                installed: false,
                cliPath: this.cliPath,
                gatewayStatus: "NOT_FOUND",
                activeSessions: 0
            };
        }
    }

    /**
     * Dispatch an autonomous background task to OpenClaw
     */
    public async dispatchTask(options: {
        taskDescription: string;
        deliverNotification?: boolean;
        recipientChannel?: string;
        recipientTarget?: string;
    }): Promise<string> {
        const { taskDescription, deliverNotification = false, recipientChannel, recipientTarget } = options;

        try {
            let cmd = `${this.cliPath} agent --message ${JSON.stringify(taskDescription)}`;
            if (deliverNotification && recipientChannel && recipientTarget) {
                cmd += ` --channel ${recipientChannel} --target ${recipientTarget} --deliver`;
            }

            const { stdout, stderr } = await execAsync(cmd, { timeout: 120000 });
            return stdout + (stderr ? `\n[STDERR]: ${stderr}` : "");
        } catch (error: any) {
            return `[OPENCLAW_WORKER_ERROR]: ${error.message}\n${error.stdout || ""}\n${error.stderr || ""}`;
        }
    }

    /**
     * Send notification to Telegram/iMessage channel via OpenClaw
     */
    public async sendChannelAlert(channel: "telegram" | "imessage", target: string, message: string): Promise<string> {
        try {
            const cmd = `${this.cliPath} message send --channel ${channel} --target ${target} --message ${JSON.stringify(message)}`;
            const { stdout } = await execAsync(cmd, { timeout: 10000 });
            return stdout.trim();
        } catch (err: any) {
            return `Channel notification failed: ${err.message}`;
        }
    }
}

export const globalOpenClawBridge = new OpenClawBridge();
