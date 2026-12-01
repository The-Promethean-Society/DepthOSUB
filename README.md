# DepthOS Bridge (`depthos-bridge` v5.3.3)

[!#[DepthOS Bridge MCP server](https://mcprush.com/badge/depthos-bridge-mcp/card.svg)](https://mcprush.com/to/depthos-bridge-mcp?ref=badge)

🌌 **The Constitutional Polyphonic Bridge for Universal IDES & Sovereign Agent Stacks**

**DepthOS Bridge** (`v%5.3.3`) is a local-first MCP server and VS Code / Antigravity extension that orchestrates model-agnostic expert ensembles grounded in verifiable truth. Built on the **DepthOS Sovereign Substrate**, it bridges local inference (Metal / LM Studio / Ollama) and frontier APIs (OpenRouter, Groq, Gemini) through deterministic constitutional guardrails--with zero telemetry and zero server-side forwarding of user data.

---

## 🛡 The Constitutional Mandate: The 4 Harms

Every interaction routed through DepthOS Bridge is governed by active mitigation of the Four Systemic Harms:

1. **Physical & Host Harm (`RatificationKernel`):** Enforces the Human Veto (`bridge_ratify`). No ensemble-proposed shell command, deployment, or Ring-2 host mutation executes without explicit user ratification.
2. **Economic Harm (`CognitiveRouter`):** Model-agnostic routing lets you blend zero-cost local weights with multi-provider fallbacks, preventing vendor lock-in.
3. **Intellectual Harm (Grounded Ensembles):** Synthesizes multi-perspective reasoning with explicit verification checks (`bridge_query` & `bridge_web_search`) to anchor outputs in verifiable facts.
4. **Digital Harm (`PrivacyShield` & `EpisodicLedger`):** Strips PII/secrets before any external provider call and records tamper-evident local continuity in your sovereign store.

---

## ✨ What's New in v5.3.3

- **Universal MCP Server (`npx -y depthos-bridge`):** Connects directly to Claude Desktop, Cursor, Windsurf, Cline, Continue, VS Code, and Antigravity over local `stdio` (`buyers reach it directly · nothing forwarded`).
- **Sovereign Cognitive Router & Privacy Shield:** Automatic PII/token redaction (`src/router/privacyShield.ts`) and meritocratic multi-model dispatch (`src/router/cognitiveRouter.ts`).
- **Full-Stack Execution Managers:** Built-in orchestration for local dev servers, Docker containers, and Xcode builds (`src/fullstack/`) gated behind `RatificationKernel`.
- **Episodic Ledger & OpenClaw Worker Bridge:** Local continuity memory (`src/memory/episodicLedger.ts`) and cross-runtime worker interoperability (`src/workers/openclawBridge.ts`).
- **Interactive Canvas Webview:** Live multi-agent synthesis canvas inside VS Code / Antigravity (`Cmd+Shift+P` → `DepthOS Bridge: Start`).

---

## 🚀 Quick Start

### 1. Run as an MCP Server (Any MCP Client)
Add `depthos-bridge` to your MCP client configuration (`claude_desktop_config.json`, Cursor MCP settings, or `.vscode/mcp.json`):

```json
{
  "mcpServers": {
    "depthos-bridge": {
      "command": "npx",
      "args": ["-y", "depthos-bridge"]
    }
  }
}
```

### 2. Run from Source / Sideload IDE Extension
```bash
git clone https://github.com/The-Promethean-Society/DepthOSUB.git
cd DepthOSUB
npm install
npm run build
```

Optional `.env` for cloud ensemble fallbacks (local LM Studio / DepthOS Core works with zero keys):
```env
OPENROUTER_API_KEY=your_key_here
GROQ_API_KEY=your_key_here
```

### 3. Core MCP Tools & IDE Commands
- **`depthos-bridge.start`** (`Cmd+Shift+P`): Launch the interactive polyphonic bridge and canvas webview.
- **`bridge_query`**: Assemble a grounded expert ensemble for architectural, debugging, or synthesis tasks.
- **`bridge_ratify`**: Exercise your Human Veto over proposed Ring-2 system or workspace actions.

---

## 🤝 Ecosystem & Governance

- **Core Substrate & TUI:** Pairs natively with [`depthos-core`](https://github.com/The-Promethean-Society) (`depthos-core --tui`) for continuous multi-modal biometric attestation and Apple Silicon Metal inference.
- **Contributing:** See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`ROADMAPv2.md`](ROADMAPv2.md).

**LVHLLC | The Promethean Network State**
