/**
 * DepthOS Docker Full-Stack Sandbox Manager
 * Manages containerized microservices, databases (Postgres/Redis), and test environments.
 */

import { exec } from "child_process";
import { promisify } from "util";
import * as fs from "fs";
import * as path from "path";

const execAsync = promisify(exec);

export interface DockerServiceConfig {
    name: string;
    image: string;
    ports?: string[];
    environment?: Record<string, string>;
    volumes?: string[];
}

export interface DockerStackStatus {
    daemonRunning: boolean;
    activeContainers: Array<{ id: string; name: string; status: string; ports: string }>;
    mode: "REAL_CONTAINER" | "SIMULATED_SANDBOX";
}

export class DockerManager {
    /**
     * Checks if the Docker daemon is responding
     */
    public async isDaemonRunning(): Promise<boolean> {
        try {
            await execAsync("docker info", { timeout: 3000 });
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Get running containers status
     */
    public async getStatus(): Promise<DockerStackStatus> {
        const daemon = await this.isDaemonRunning();
        if (!daemon) {
            return {
                daemonRunning: false,
                activeContainers: [],
                mode: "SIMULATED_SANDBOX"
            };
        }

        try {
            const { stdout } = await execAsync('docker ps --format "{{.ID}}|{{.Names}}|{{.Status}}|{{.Ports}}"');
            const lines = stdout.trim().split("\n").filter(Boolean);
            const containers = lines.map(line => {
                const [id, name, status, ports] = line.split("|");
                return { id, name, status, ports };
            });

            return {
                daemonRunning: true,
                activeContainers: containers,
                mode: "REAL_CONTAINER"
            };
        } catch {
            return {
                daemonRunning: false,
                activeContainers: [],
                mode: "SIMULATED_SANDBOX"
            };
        }
    }

    /**
     * Generate a full-stack docker-compose template for rapid webapp development
     */
    public generateComposeTemplate(options: {
        projectName: string;
        includePostgres?: boolean;
        includeRedis?: boolean;
        webPort?: number;
        apiPort?: number;
    }): string {
        const { projectName, includePostgres = true, includeRedis = false, webPort = 3000, apiPort = 8080 } = options;

        let compose = `version: '3.8'\n\nservices:\n`;

        if (includePostgres) {
            compose += `  postgres:\n    image: postgres:16-alpine\n    container_name: ${projectName}-postgres\n    restart: unless-stopped\n    environment:\n      POSTGRES_USER: devuser\n      POSTGRES_PASSWORD: devpassword\n      POSTGRES_DB: ${projectName}_db\n    ports:\n      - "5432:5432"\n    volumes:\n      - pgdata:/var/lib/postgresql/data\n\n`;
        }

        if (includeRedis) {
            compose += `  redis:\n    image: redis:7-alpine\n    container_name: ${projectName}-redis\n    restart: unless-stopped\n    ports:\n      - "6379:6379"\n\n`;
        }

        compose += `  app:\n    build:\n      context: .\n      dockerfile: Dockerfile\n    container_name: ${projectName}-app\n    ports:\n      - "${webPort}:${webPort}"\n`;
        if (includePostgres) {
            compose += `    depends_on:\n      - postgres\n    environment:\n      DATABASE_URL: postgres://devuser:devpassword@postgres:5432/${projectName}_db\n`;
        }

        if (includePostgres) {
            compose += `\nvolumes:\n  pgdata:\n`;
        }

        return compose;
    }

    /**
     * Launch or stop a stack in workspace
     */
    public async manageStack(workspaceDir: string, action: "up" | "down" | "logs", composeFile = "docker-compose.depthos.yml"): Promise<string> {
        const daemon = await this.isDaemonRunning();
        if (!daemon) {
            return `[SIMULATED_SANDBOX]: Docker daemon is not running. Action '${action}' simulated for dev environment.`;
        }

        const fullPath = path.resolve(workspaceDir, composeFile);
        if (!fs.existsSync(fullPath) && action !== "down") {
            throw new Error(`Compose file ${composeFile} not found in ${workspaceDir}`);
        }

        const cmd = action === "up" 
            ? `docker compose -f ${composeFile} up -d` 
            : action === "down" 
            ? `docker compose -f ${composeFile} down` 
            : `docker compose -f ${composeFile} logs --tail=50`;

        const { stdout, stderr } = await execAsync(cmd, { cwd: workspaceDir });
        return stdout + (stderr ? `\n[STDERR]: ${stderr}` : "");
    }
}

export const globalDockerManager = new DockerManager();
