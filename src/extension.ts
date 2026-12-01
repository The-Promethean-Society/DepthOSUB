import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import { globalLedger } from './memory/episodicLedger.js';
import { querySystemOne } from './systemOneClient.js';
import { BoundedScratchpadHistory } from './scratchpad.js';

export function activate(context: vscode.ExtensionContext) {
  console.log('[DepthOS Sovereign Core] Initializing lean sovereign runtime...');

  const provider = new SovereignViewProvider(context.extensionUri);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('depthos-bridge-view', provider)
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('depthos-bridge.openCanvas', () => {
      vscode.window.showInformationMessage('DepthOS Sovereign Canvas Active');
    })
  );
}

export function deactivate() {}

class SovereignViewProvider implements vscode.WebviewViewProvider {
  private _view?: vscode.WebviewView;
  private scratchpad: BoundedScratchpadHistory = new BoundedScratchpadHistory();

  constructor(private readonly _extensionUri: vscode.Uri) {}

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ) {
    this._view = webviewView;

    const webviewDist = path.join(this._extensionUri.fsPath, 'dist', 'webview');
    const webviewSrc = path.join(this._extensionUri.fsPath, 'src', 'webview');

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        this._extensionUri,
        vscode.Uri.file(webviewDist),
        vscode.Uri.file(webviewSrc)
      ]
    };

    webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (msg: any) => {
      const command = msg?.command || msg?.type || msg?.action;
      const userText = msg?.text || msg?.content || msg?.query || (typeof msg?.data === 'string' ? msg.data : msg?.data?.text) || '';

      switch (command) {
        case 'query':
          await this.handleUserQuery(userText);
          break;

        case 'resetCluster':
          this.scratchpad = new BoundedScratchpadHistory();
          this.postMessage({ type: 'status', text: 'CLUSTER RESET' });
          break;

        case 'openCanvas':
          vscode.commands.executeCommand('depthos-bridge.openCanvas');
          break;

        case 'updateSetting':
          break;
      }
    });
  }

  private async handleUserQuery(userQuery: string) {
    if (!userQuery || !userQuery.trim()) return;

    const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
    this.postMessage({ type: 'status', text: '⚡ Jev-NLU: Triaging Intent...' });

    // Step 1: System 1 Intent & Hazard Gating (<20 microseconds)
    const sys1 = await querySystemOne(userQuery);

    if (sys1.isHazard) {
      this.postMessage({
        type: 'speech',
        role: 'Sentinel',
        text: '❌ BLOCKED BY SYSTEM 1 GATE: The requested operation was flagged as a destructive hazard.'
      });
      this.postMessage({ type: 'status', text: 'IDLE' });
      return;
    }

    const queryLower = userQuery.toLowerCase();
    const isInspect = ['file', 'files', 'folder', 'folders', 'what is in', 'directory', 'directories', 'list', 'tree'].some(w => queryLower.includes(w));
    const needsExplanation = ['explain', 'why', 'how', 'analyze', 'review', 'summarize', 'describe'].some(w => queryLower.includes(w));

    // Step 2: TRACK 1 - Zero-LLM Fast-Path (<50 milliseconds)
    if (isInspect && !needsExplanation) {
      try {
        this.postMessage({ type: 'status', text: '⚡ Fast-Path: Inspecting Filesystem...' });
        const isFolderOnly = queryLower.includes('folder');
        const cmd = isFolderOnly ? 'ls -la | grep "^d"' : 'ls -la';
        const cmdOutput = cp.execSync(cmd, { cwd, encoding: 'utf8', timeout: 5000 });

        // Commit turn to immutable Merkle Ledger
        const block = globalLedger.commitTurn(userQuery, cmdOutput, 'Fast-path inspection');
        globalLedger.setFact('last_inspected_path', cwd, block.blockHash);

        const title = isFolderOnly ? 'Workspace Folders' : 'Workspace Directory Listing';
        this.postMessage({
          type: 'speech',
          role: 'Architect',
          text: `**${title} (Fast-Path <50ms):**\n\`\`\`text\n${cmdOutput.trim()}\n\`\`\``
        });
        this.postMessage({ type: 'status', text: 'IDLE' });
        return;
      } catch (err: any) {
        this.postMessage({
          type: 'speech',
          role: 'Architect',
          text: `⚠️ Execution error: ${err?.message || err}`
        });
        this.postMessage({ type: 'status', text: 'IDLE' });
        return;
      }
    }

    // Step 3: TRACK 2 - Synthesis-Path (Single-Pass Qwen 14B, 4-6 seconds)
    this.postMessage({ type: 'status', text: '📚 Librarian: Synthesizing Response...' });

    let contextPayload = '';
    if (isInspect) {
      try {
        contextPayload = cp.execSync('ls -la', { cwd, encoding: 'utf8', timeout: 5000 });
      } catch (_) {}
    }

    const promptMessages = [
      {
        role: 'system',
        content: 'You are the Librarian: the primary sovereign intelligence for this workspace. Answer concisely, directly, and conversationally based on verified context. Do not output raw JSON task blocks or tool call strings.'
      }
    ];

    if (contextPayload) {
      promptMessages.push({
        role: 'system',
        content: `[VERIFIED WORKSPACE DIRECTORY STATE]:\n${contextPayload}`
      });
    }

    promptMessages.push({ role: 'user', content: userQuery });

    try {
      const response = await fetch('http://127.0.0.1:1234/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'qwen/qwen2.5-coder-14b',
          messages: promptMessages,
          temperature: 0.3,
          max_tokens: 1024
        })
      });

      if (!response.ok) {
        throw new Error(`LM Studio returned status ${response.status}`);
      }

      const data = (await response.json()) as any;
      const reply = data?.choices?.[0]?.message?.content || 'No response generated.';

      // Commit to Merkle Ledger
      const block = globalLedger.commitTurn(userQuery, contextPayload, reply);
      globalLedger.setFact('last_response_hash', block.blockHash, block.blockHash);

      this.postMessage({
        type: 'speech',
        role: 'Architect',
        text: reply
      });
    } catch (err: any) {
      this.postMessage({
        type: 'speech',
        role: 'Architect',
        text: `⚠️ Inference error: ${err?.message || err}. Verify LM Studio is running on port 1234.`
      });
    }

    this.postMessage({ type: 'status', text: 'IDLE' });
  }

  private postMessage(msg: any) {
    if (this._view) {
      this._view.webview.postMessage(msg);
    }
  }

  private _getHtmlForWebview(webview: vscode.Webview): string {
    const webviewDist = path.join(this._extensionUri.fsPath, 'dist', 'webview');
    const webviewSrc = path.join(this._extensionUri.fsPath, 'src', 'webview');
    const webviewDir = fs.existsSync(webviewDist) ? webviewDist : webviewSrc;
    const indexPath = path.join(webviewDir, 'index.html');

    if (fs.existsSync(indexPath)) {
      let html = fs.readFileSync(indexPath, 'utf8');

      // Strip restrictive CSP meta tags to ensure local scripts run cleanly
      html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/gi, '');

      // Resolve all local script and style assets to Webview URIs
      const scriptUri = webview.asWebviewUri(vscode.Uri.file(path.join(webviewDir, 'script.js')));
      const styleUri = webview.asWebviewUri(vscode.Uri.file(path.join(webviewDir, 'style.css')));

      html = html.replace(/<script[^>]*src=["'][^"']*script\.js["'][^>]*><\/script>/gi, `<script src="${scriptUri}"></script>`);
      html = html.replace(/<link[^>]*href=["'][^"']*style\.css["'][^>]*>/gi, `<link rel="stylesheet" href="${styleUri}">`);

      return html;
    }
    return `<!DOCTYPE html><html><body><h3>DepthOS Sovereign Studio</h3></body></html>`;
  }
}
