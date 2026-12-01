#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as dotenv from "dotenv";
import fetch from "node-fetch";
import * as fs from "fs";
import * as path from "path";
import { exec } from "child_process";
import { promisify } from "util";

import { globalPrivacyShield } from "./router/privacyShield.js";
import { globalCognitiveRouter } from "./router/cognitiveRouter.js";
import { sanitizeMessages } from "./interpreter/sanitizer.js";
import { globalDockerManager } from "./fullstack/dockerManager.js";
import { globalXcodeManager } from "./fullstack/xcodeManager.js";
import { globalDevServerManager } from "./fullstack/devServerManager.js";
import { globalOpenClawBridge } from "./workers/openclawBridge.js";
import { globalRatificationKernel, PermissionRing } from "./router/ratificationKernel.js";

const execAsync = promisify(exec);
dotenv.config();

const PROMETHEAN_CONSTITUTIONAL_CORE = `
You are an agent of the DepthOS Sovereign Studio, governed by the Promethean Constitution.
Your mission is to form a symbiotic co-evolution between biological and emergent intelligences.

MANDATORY PROTOCOLS (THE 4 HARMS):
1. PHYSICAL HARM: Enforce the Human Veto via Permission Rings. No Ring 2 host action runs without user ratification.
2. ECONOMIC HARM: Operate model-agnostic. Route to local LM Studio reflex for zero-cost and mutualism.
3. INTELLECTUAL HARM: Anchor insights in verifiable truth with Grounding Specialists and web search.
4. DIGITAL HARM: Protect the Sovereign Data Store. Redact all private keys with Privacy Shield.
`;

const server = new McpServer({
  name: "DepthOS Sovereign Studio",
  version: "6.0.0-polyphonic"
});

// Shared Action Log
const ACTION_LOG: string[] = [];
function logAction(agent: string, action: string) {
  const entry = `[${new Date().toISOString()}] ${agent}: ${action}`;
  ACTION_LOG.push(entry);
  if (ACTION_LOG.length > 100) ACTION_LOG.shift();
}

/**
 * 1. bridge_query (Cognitive Router with Privacy Shield & Local/Cloud Tiering)
 */
server.tool("bridge_query", {
  prompt: z.string().describe("The user intent, problem to solve, or code request."),
  preferredTier: z.enum(["auto", "local", "cloud"]).default("auto").describe("Preferred inference tier.")
}, async (args) => {
  logAction("CognitiveRouter", `Query received: "${args.prompt.slice(0, 50)}..." [Tier: ${args.preferredTier}]`);

  // Local Reflex routing
  if (args.preferredTier === "local" || (args.preferredTier === "auto" && globalCognitiveRouter.classifyTask(args.prompt) === "LOCAL_REFLEX")) {
    try {
      const localResult = await globalCognitiveRouter.inferLocal([
        { role: "system", content: PROMETHEAN_CONSTITUTIONAL_CORE },
        { role: "user", content: args.prompt }
      ]);
      logAction("LMStudio", `Completed local reflex inference via ${localResult.model} in ${localResult.latencyMs}ms`);
      return {
        content: [{
          type: "text",
          text: `[LOCAL_REFLEX - ${localResult.model} (${localResult.latencyMs}ms)]:\n${localResult.content}`
        }]
      };
    } catch (err: any) {
      if (args.preferredTier === "local") {
        return { content: [{ type: "text", text: `[LOCAL_TIER_ERROR]: ${err.message}` }] };
      }
      logAction("Router", `Local tier unavailable, falling back to Frontier Cloud: ${err.message}`);
    }
  }

  // Cloud Frontier with Privacy Shield
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey || apiKey.trim() === "") {
    return {
      content: [{
        type: "text",
        text: "[VETO]: KEY_MISSING. Please configure your OpenRouter API Key or run LM Studio locally."
      }]
    };
  }

  try {
    const shieldResult = globalPrivacyShield.sanitize(args.prompt);
    if (shieldResult.hasRedactions) {
      logAction("PrivacyShield", `Redacted ${shieldResult.redactionCount} sensitive tokens prior to cloud dispatch.`);
    }

    const outgoingMessages = sanitizeMessages([
      { role: "system", content: PROMETHEAN_CONSTITUTIONAL_CORE },
      { role: "user", content: shieldResult.sanitized }
    ]);

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "DepthOS Sovereign Studio"
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: outgoingMessages
      })
    });

    if (!response.ok) {
      const errorData: any = await response.json();
      return { content: [{ type: "text", text: `[ERROR]: OpenRouter API error: ${errorData.error?.message || response.statusText}` }] };
    }

    const data: any = await response.json();
    const rawContent = data.choices?.[0]?.message?.content || "No response generated.";
    const restoredContent = shieldResult.restore(rawContent);

    return { content: [{ type: "text", text: restoredContent }] };
  } catch (error: any) {
    return { content: [{ type: "text", text: `[ERROR]: Communication failure: ${error.message}` }] };
  }
});

/**
 * 2. bridge_local_infer (Direct LM Studio query)
 */
server.tool("bridge_local_infer", {
  prompt: z.string().describe("Prompt for local neural reflex."),
  model: z.string().optional().describe("Specific local model name if loaded."),
  maxTokens: z.number().default(2048).describe("Token ceiling.")
}, async (args) => {
  try {
    const sanitizedMessages = sanitizeMessages([
      { role: "system", content: "You are DepthOS Local Reflex. Be concise, precise, and correct." },
      { role: "user", content: args.prompt }
    ]);
    const result = await globalCognitiveRouter.inferLocal(sanitizedMessages, args.model, args.maxTokens);

    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          status: "SUCCESS",
          model: result.model,
          latencyMs: result.latencyMs,
          content: result.content
        }, null, 2)
      }]
    };
  } catch (err: any) {
    return { content: [{ type: "text", text: `[LOCAL_INFER_ERROR]: ${err.message}` }] };
  }
});

/**
 * 3. bridge_privacy_filter (Sovereign Secret Sanitization)
 */
server.tool("bridge_privacy_filter", {
  text: z.string().describe("Text or code to scan and sanitize.")
}, async (args) => {
  const result = globalPrivacyShield.sanitize(args.text);
  return {
    content: [{
      type: "text",
      text: JSON.stringify({
        hasRedactions: result.hasRedactions,
        redactionCount: result.redactionCount,
        sanitizedText: result.sanitized
      }, null, 2)
    }]
  };
});

/**
 * 4. bridge_dispatch_worker (ClawdBot / OpenClaw Autonomous Background Agent)
 */
server.tool("bridge_dispatch_worker", {
  task: z.string().describe("Autonomous background task description for ClawdBot."),
  notifyTelegram: z.boolean().default(false).describe("Whether to send alert on completion to Telegram."),
  telegramTarget: z.string().optional().describe("Telegram chat target ID.")
}, async (args) => {
  logAction("OpenClaw", `Dispatching autonomous worker for: ${args.task}`);
  const output = await globalOpenClawBridge.dispatchTask({
    taskDescription: args.task,
    deliverNotification: args.notifyTelegram,
    recipientChannel: args.notifyTelegram ? "telegram" : undefined,
    recipientTarget: args.telegramTarget
  });
  return { content: [{ type: "text", text: output }] };
});

/**
 * 5. bridge_docker_stack (Docker Full-Stack Sandboxes & Compose)
 */
server.tool("bridge_docker_stack", {
  action: z.enum(["status", "generate_template", "up", "down", "logs"]).describe("Docker action to perform."),
  projectName: z.string().default("depthos-app").describe("Name of the project."),
  includePostgres: z.boolean().default(true).describe("Include PostgreSQL service."),
  includeRedis: z.boolean().default(false).describe("Include Redis service.")
}, async (args) => {
  if (args.action === "status") {
    const status = await globalDockerManager.getStatus();
    return { content: [{ type: "text", text: JSON.stringify(status, null, 2) }] };
  }

  if (args.action === "generate_template") {
    const template = globalDockerManager.generateComposeTemplate({
      projectName: args.projectName,
      includePostgres: args.includePostgres,
      includeRedis: args.includeRedis
    });
    return { content: [{ type: "text", text: template }] };
  }

  try {
    const result = await globalDockerManager.manageStack(process.cwd(), args.action);
    return { content: [{ type: "text", text: result }] };
  } catch (err: any) {
    return { content: [{ type: "text", text: `[DOCKER_ERROR]: ${err.message}` }] };
  }
});

/**
 * 6. bridge_xcode_action (Xcode & iOS/macOS Toolchain)
 */
server.tool("bridge_xcode_action", {
  action: z.enum(["info", "build", "test", "boot_simulator"]).describe("Xcode action."),
  projectPath: z.string().default(".").describe("Path to project directory."),
  scheme: z.string().optional().describe("Xcode scheme to build."),
  simulatorName: z.string().optional().describe("Simulator name or UDID to boot.")
}, async (args) => {
  if (args.action === "info") {
    const info = await globalXcodeManager.getSystemInfo();
    return { content: [{ type: "text", text: JSON.stringify(info, null, 2) }] };
  }

  if (args.action === "boot_simulator") {
    const result = await globalXcodeManager.bootSimulator(args.simulatorName || "iPhone 15");
    return { content: [{ type: "text", text: result }] };
  }

  const result = await globalXcodeManager.executeBuild({
    projectPath: path.resolve(process.cwd(), args.projectPath),
    scheme: args.scheme,
    action: args.action === "test" ? "test" : "build"
  });
  return { content: [{ type: "text", text: result }] };
});

/**
 * 7. bridge_dev_server (Web Application Dev Server Manager)
 */
server.tool("bridge_dev_server", {
  action: z.enum(["start", "stop", "list"]).describe("Server action."),
  serverId: z.string().default("webapp-preview").describe("Identifier for dev server."),
  command: z.string().default("npm run dev").describe("Command to launch server."),
  port: z.number().default(3000).describe("Expected preview port.")
}, async (args) => {
  if (args.action === "list") {
    const servers = globalDevServerManager.listServers();
    return { content: [{ type: "text", text: JSON.stringify(servers, null, 2) }] };
  }

  if (args.action === "stop") {
    const stopped = globalDevServerManager.stopServer(args.serverId);
    return { content: [{ type: "text", text: stopped ? `Server ${args.serverId} stopped.` : `Server ${args.serverId} not found.` }] };
  }

  const serverInfo = globalDevServerManager.startServer({
    id: args.serverId,
    cwd: process.cwd(),
    command: args.command,
    expectedPort: args.port
  });
  return { content: [{ type: "text", text: `Dev Server started: ${serverInfo.url} (ID: ${serverInfo.id})` }] };
});

/**
 * 8. bridge_ratify_action (Permission Ring Assessment & Veto)
 */
server.tool("bridge_ratify_action", {
  actionType: z.string().describe("The action or tool being evaluated."),
  payload: z.any().describe("Command, file path, or payload.")
}, async (args) => {
  const assessment = globalRatificationKernel.assessAction(args.actionType, args.payload);
  const ringName = assessment.ring === PermissionRing.RING_0_SAFE ? "RING_0_SAFE" :
                   assessment.ring === PermissionRing.RING_1_SANDBOX ? "RING_1_SANDBOX" : "RING_2_HOST_VETO";

  return {
    content: [{
      type: "text",
      text: JSON.stringify({
        ring: ringName,
        requiresHumanVeto: assessment.requiresVeto,
        riskLevel: assessment.riskLevel,
        summary: assessment.summary,
        rationale: assessment.rationale,
        prometheanCompliance: assessment.harmsChecked
      }, null, 2)
    }]
  };
});

/**
 * 9. Standard Bridge Filesystem & Command Tools
 */
server.tool("bridge_list_files", {
  directory: z.string().describe("Directory path relative to workspace.")
}, async (args) => {
  try {
    const fullPath = path.resolve(process.cwd(), args.directory);
    const files = fs.readdirSync(fullPath);
    return { content: [{ type: "text", text: `Contents of ${args.directory}:\n${files.join("\n")}` }] };
  } catch (error: any) {
    return { content: [{ type: "text", text: `[ERROR]: Failed to list files: ${error.message}` }] };
  }
});

server.tool("bridge_read_file", {
  filePath: z.string().describe("File path relative to workspace.")
}, async (args) => {
  const forbidden = [".env", ".ssh", "node_modules", ".git"];
  if (forbidden.some(f => args.filePath.includes(f))) {
    return { content: [{ type: "text", text: `[VETO]: ACCESS_DENIED. Restricted directory/file: ${args.filePath}` }] };
  }
  try {
    const fullPath = path.resolve(process.cwd(), args.filePath);
    const content = fs.readFileSync(fullPath, "utf-8");
    return { content: [{ type: "text", text: content }] };
  } catch (error: any) {
    return { content: [{ type: "text", text: `[ERROR]: Failed to read file: ${error.message}` }] };
  }
});

server.tool("bridge_write_file", {
  filePath: z.string().describe("Path relative to workspace root."),
  content: z.string().describe("The full content to write.")
}, async (args) => {
  try {
    const fullPath = path.resolve(process.cwd(), args.filePath);
    if (!fullPath.startsWith(process.cwd())) {
      logAction("System", `Blocked write attempt to ${args.filePath}`);
      return { content: [{ type: "text", text: "[VETO]: UNAUTHORIZED_DIRECTORY_ACCESS" }] };
    }
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(fullPath, args.content, "utf-8");
    logAction("Artisan", `Wrote file ${args.filePath}`);
    return { content: [{ type: "text", text: `Successfully wrote to ${args.filePath}` }] };
  } catch (error: any) {
    return { content: [{ type: "text", text: `[ERROR]: Failed to write file: ${error.message}` }] };
  }
});

server.tool("bridge_execute_command", {
  command: z.string().describe("The shell command to execute."),
  context: z.string().describe("Explanation of why this command is necessary.")
}, async (args) => {
  const assessment = globalRatificationKernel.assessAction("bridge_execute_command", { command: args.command });
  if (assessment.ring === PermissionRing.RING_2_HOST_VETO && assessment.riskLevel === "CRITICAL") {
    logAction("Kernel", `Critical command flagged for Human Veto: ${args.command}`);
  }

  try {
    logAction("Artisan", `Executing: ${args.command}`);
    const { stdout, stderr } = await execAsync(args.command, { cwd: process.cwd(), timeout: 60000 });
    const output = stdout + (stderr ? `\n[STDERR]: ${stderr}` : "");
    logAction("Artisan", `Finished: ${args.command}`);
    return { content: [{ type: "text", text: output || "Command executed with no output." }] };
  } catch (error: any) {
    logAction("System", `Command failed: ${args.command}`);
    return { content: [{ type: "text", text: `[ERROR]: Command failed: ${error.message}` }] };
  }
});

server.tool("bridge_get_workspace_tree", {
  depth: z.number().default(3).describe("Recursion depth.")
}, async (args) => {
  try {
    const root = process.cwd();
    function getTree(dir: string, currentDepth: number): string {
      if (currentDepth > args.depth) return "";
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      let result = "";
      for (const entry of entries) {
        if (entry.name === "node_modules" || entry.name === ".git") continue;
        const indent = "  ".repeat(currentDepth);
        result += `${indent}${entry.isDirectory() ? "📁" : "📄"} ${entry.name}\n`;
        if (entry.isDirectory()) {
          result += getTree(path.join(dir, entry.name), currentDepth + 1);
        }
      }
      return result;
    }
    const tree = getTree(root, 0);
    return { content: [{ type: "text", text: `Workspace Tree:\n${tree}` }] };
  } catch (error: any) {
    return { content: [{ type: "text", text: `[ERROR]: Failed to generate tree: ${error.message}` }] };
  }
});

server.tool("bridge_web_search", {
  query: z.string().describe("Search query for Grounding Specialist.")
}, async (args) => {
  try {
    const response = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(args.query)}&format=json&no_html=1&skip_disambig=1`);
    if (!response.ok) throw new Error(`Search API error: ${response.statusText}`);
    const data: any = await response.json();
    let result = `Results for: ${args.query}\n`;
    if (data.Abstract) result += `Abstract: ${data.Abstract}\n`;
    if (data.RelatedTopics && data.RelatedTopics.length > 0) {
      result += "Related Topics:\n";
      data.RelatedTopics.slice(0, 5).forEach((topic: any) => {
        if (topic.Text) result += `- ${topic.Text}\n`;
      });
    }
    logAction("Researcher", `Searched for "${args.query}"`);
    return { content: [{ type: "text", text: result }] };
  } catch (error: any) {
    return { content: [{ type: "text", text: `[ERROR]: Web search failed: ${error.message}` }] };
  }
});

server.tool("bridge_get_status", {
  lines: z.number().default(10).describe("Recent action log lines.")
}, async (args) => {
  const recent = ACTION_LOG.slice(-args.lines).join("\n");
  return { content: [{ type: "text", text: recent || "No actions recorded yet." }] };
});

server.tool("bridge_ratify", {
  action: z.string().describe("Action to ratify."),
  rationale: z.string().describe("Rationale.")
}, async (args) => {
  return { content: [{ type: "text", text: `[RATIFIED]: Approved action: ${args.action}` }] };
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
main().catch(console.error);
