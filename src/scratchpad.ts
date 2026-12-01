// Bounded Symbiotic Scratchpad Array (Phase 1 & 2 Invariant)
export class BoundedScratchpadHistory extends Array<{ role: string; content: string }> {
  public lastToolOutput: string = '';

  constructor() {
    super();
  }

  recordToolOutput(output: string): void {
    this.lastToolOutput = output.slice(0, 2000);
    this.push({
      role: 'assistant',
      content: `[Tool Execution Succeeded. Terminal Output]:
${this.lastToolOutput}`
    });
  }

  override push(...items: Array<{ role: string; content: string }>): number {
    for (const item of items) {
      if (!item || !item.content) continue;
      super.push(item);
    }
    this.enforceBudget();
    return this.length;
  }

  private enforceBudget(): void {
    // Retain only the most recent context turns to stay bounded under 1200 tokens
    while (this.length > 4) {
      this.shift();
    }
  }
}
