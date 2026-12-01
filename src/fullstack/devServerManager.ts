/**
 * DepthOS Dev Server Manager
 * Starts and tracks local web application preview servers (Vite, Next.js, Flutter Web).
 */

import { spawn, ChildProcess } from "child_process";

export interface ActiveServer {
    id: string;
    command: string;
    port: number;
    url: string;
    startedAt: string;
    process: ChildProcess;
    recentLogs: string[];
}

export class DevServerManager {
    private servers = new Map<string, ActiveServer>();

    /**
     * Launch a background dev server (e.g. npm run dev, vite, flutter run -d web-server)
     */
    public startServer(options: {
        id: string;
        cwd: string;
        command: string;
        args?: string[];
        expectedPort?: number;
    }): { url: string; id: string } {
        const { id, cwd, command, args = [], expectedPort = 3000 } = options;

        if (this.servers.has(id)) {
            const existing = this.servers.get(id)!;
            return { url: existing.url, id };
        }

        const child = spawn(command, args, {
            cwd,
            shell: true,
            stdio: ["ignore", "pipe", "pipe"],
            env: { ...process.env, PORT: String(expectedPort) }
        });

        const activeServer: ActiveServer = {
            id,
            command: `${command} ${args.join(" ")}`,
            port: expectedPort,
            url: `http://localhost:${expectedPort}`,
            startedAt: new Date().toISOString(),
            process: child,
            recentLogs: []
        };

        const pushLog = (data: Buffer) => {
            const text = data.toString();
            activeServer.recentLogs.push(text);
            if (activeServer.recentLogs.length > 50) activeServer.recentLogs.shift();
        };

        child.stdout?.on("data", pushLog);
        child.stderr?.on("data", pushLog);

        child.on("exit", () => {
            this.servers.delete(id);
        });

        this.servers.set(id, activeServer);
        return { url: activeServer.url, id };
    }

    /**
     * Stop a running dev server
     */
    public stopServer(id: string): boolean {
        const server = this.servers.get(id);
        if (!server) return false;
        try {
            server.process.kill("SIGTERM");
            this.servers.delete(id);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * List all active dev servers
     */
    public listServers(): Array<{ id: string; url: string; command: string; startedAt: string; logs: string }> {
        const list: any[] = [];
        for (const [id, s] of this.servers.entries()) {
            list.push({
                id,
                url: s.url,
                command: s.command,
                startedAt: s.startedAt,
                logs: s.recentLogs.slice(-5).join("\n")
            });
        }
        return list;
    }
}

export const globalDevServerManager = new DevServerManager();
