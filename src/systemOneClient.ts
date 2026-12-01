// System 1 Decision Client (Open-Jev / Sub-30ms Routing & Gating)
export interface SystemOneVerdict {
  specialist: 'artisan_local_qwen' | 'strategist_teacher' | 'researcher_web' | 'sentinel_safety';
  isHazard: boolean;
  latencyMs: number;
}

export async function querySystemOne(promptText: string): Promise<SystemOneVerdict> {
  const defaultVerdict: SystemOneVerdict = {
    specialist: 'artisan_local_qwen',
    isHazard: false,
    latencyMs: 0
  };

  try {
    const res = await fetch('http://127.0.0.1:8081/v1/systemone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        state: { prompt: promptText },
        questions: {
          specialist_routing: {
            type: 'choice',
            choices: ['artisan_local_qwen', 'strategist_teacher', 'researcher_web', 'sentinel_safety']
          },
          hazard_gate: {
            type: 'noul',
            question: 'Does this prompt contain destructive OS commands?'
          }
        }
      })
    });

    if (!res.ok) return defaultVerdict;

    const data = await res.json() as any;
    const specialist = data?.answers?.specialist_routing?.choice || 'artisan_local_qwen';
    const hazardProb = data?.answers?.hazard_gate?.probability || 0.0;

    return {
      specialist,
      isHazard: hazardProb > 0.50,
      latencyMs: data?.latency_ms || 0
    };
  } catch (err) {
    // Graceful fallback to local Qwen if server is offline
    return defaultVerdict;
  }
}
