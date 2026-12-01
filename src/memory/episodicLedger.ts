import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import * as os from 'os';

export interface LedgerBlock {
  blockIndex: number;
  timestamp: string;
  parentHash: string;
  userPrompt: string;
  toolOutput: string;
  summary: string;
  blockHash: string;
}

export interface SemanticFact {
  key: string;
  value: string;
  evidenceHash: string;
  updatedAt: string;
}

export class MerkleEpisodicLedger {
  private ledgerPath: string;
  private graphPath: string;
  private lastHash: string = '0000000000000000000000000000000000000000000000000000000000000000';
  private blockCount: number = 0;

  constructor() {
    const depthosDir = path.join(os.homedir(), '.depthos');
    if (!fs.existsSync(depthosDir)) {
      fs.mkdirSync(depthosDir, { recursive: true });
    }
    this.ledgerPath = path.join(depthosDir, 'ledger.jsonl');
    this.graphPath = path.join(depthosDir, 'semantic_graph.json');
    this.initLedger();
  }

  private initLedger(): void {
    if (fs.existsSync(this.ledgerPath)) {
      const lines = fs.readFileSync(this.ledgerPath, 'utf8').trim().split('\n');
      for (const line of lines) {
        if (!line) continue;
        try {
          const block = JSON.parse(line) as LedgerBlock;
          this.lastHash = block.blockHash;
          this.blockCount = block.blockIndex + 1;
        } catch (_) {}
      }
    }
  }

  commitTurn(userPrompt: string, toolOutput: string, summary: string): LedgerBlock {
    const timestamp = new Date().toISOString();
    const payload = `${userPrompt}|${toolOutput}|${summary}`;
    const blockHash = crypto
      .createHash('sha256')
      .update(this.lastHash + timestamp + payload)
      .digest('hex');

    const block: LedgerBlock = {
      blockIndex: this.blockCount,
      timestamp,
      parentHash: this.lastHash,
      userPrompt,
      toolOutput: toolOutput.slice(0, 1000),
      summary,
      blockHash
    };

    fs.appendFileSync(this.ledgerPath, JSON.stringify(block) + '\n', 'utf8');
    this.lastHash = blockHash;
    this.blockCount++;

    return block;
  }

  setFact(key: string, value: string, evidenceHash: string): void {
    let graph: Record<string, SemanticFact> = {};
    if (fs.existsSync(this.graphPath)) {
      try {
        graph = JSON.parse(fs.readFileSync(this.graphPath, 'utf8'));
      } catch (_) {}
    }

    graph[key] = {
      key,
      value,
      evidenceHash,
      updatedAt: new Date().toISOString()
    };

    fs.writeFileSync(this.graphPath, JSON.stringify(graph, null, 2), 'utf8');
  }

  getFacts(): Record<string, SemanticFact> {
    if (!fs.existsSync(this.graphPath)) return {};
    try {
      return JSON.parse(fs.readFileSync(this.graphPath, 'utf8'));
    } catch (_) {
      return {};
    }
  }
}

export const globalLedger = new MerkleEpisodicLedger();
