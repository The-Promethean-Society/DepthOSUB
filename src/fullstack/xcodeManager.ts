/**
 * DepthOS Xcode & Apple Platform Build Orchestrator
 * Integrates native iOS/macOS compilation and simulator automation.
 */

import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export interface XcodeTargetInfo {
    isXcodeInstalled: boolean;
    xcodeVersion?: string;
    availableSimulators: string[];
}

export class XcodeManager {
    /**
     * Inspect Xcode availability and installed SDKs
     */
    public async getSystemInfo(): Promise<XcodeTargetInfo> {
        try {
            const { stdout: versionOut } = await execAsync("xcodebuild -version", { timeout: 4000 });
            const xcodeVersion = versionOut.trim().split("\n")[0];

            let simulators: string[] = [];
            try {
                const { stdout: simOut } = await execAsync("xcrun simctl list devices available -j", { timeout: 4000 });
                const data = JSON.parse(simOut);
                const devicesObj = data.devices || {};
                for (const runtime of Object.keys(devicesObj)) {
                    if (runtime.includes("iOS") || runtime.includes("visionOS")) {
                        const devs = devicesObj[runtime] || [];
                        devs.forEach((d: any) => {
                            if (d.isAvailable) simulators.push(`${d.name} (${d.udid})`);
                        });
                    }
                }
            } catch {
                simulators = ["iOS Simulator (Default)"];
            }

            return {
                isXcodeInstalled: true,
                xcodeVersion,
                availableSimulators: simulators.slice(0, 10)
            };
        } catch {
            return {
                isXcodeInstalled: false,
                availableSimulators: []
            };
        }
    }

    /**
     * Build or test an iOS / macOS target
     */
    public async executeBuild(options: {
        projectPath: string;
        scheme?: string;
        destination?: string;
        action?: "build" | "test" | "clean";
    }): Promise<string> {
        const { projectPath, scheme, destination = "generic/platform=iOS Simulator", action = "build" } = options;

        let cmd = `xcodebuild -destination "${destination}" ${action}`;
        if (scheme) {
            cmd += ` -scheme "${scheme}"`;
        }

        try {
            const { stdout, stderr } = await execAsync(cmd, { cwd: projectPath, timeout: 60000 });
            return stdout + (stderr ? `\n[STDERR]: ${stderr}` : "");
        } catch (error: any) {
            return `[XCODE_BUILD_ERROR]: ${error.message}\n${error.stdout || ""}\n${error.stderr || ""}`;
        }
    }

    /**
     * Boot an iOS Simulator for live app testing
     */
    public async bootSimulator(udidOrName: string): Promise<string> {
        try {
            await execAsync(`xcrun simctl boot "${udidOrName}"`);
            await execAsync("open -a Simulator");
            return `Simulator ${udidOrName} booted and opened.`;
        } catch (err: any) {
            return `Simulator boot note: ${err.message}`;
        }
    }
}

export const globalXcodeManager = new XcodeManager();
