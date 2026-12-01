import fetch from 'node-fetch';
import { NodeCapability } from './protocol.js';

export interface DiscoveryResult {
    protocol: 'openai' | 'anthropic' | 'google' | 'mcp' | 'unknown';
    capabilities: NodeCapability[];
    metadata: Record<string, any>;
}

/**
 * DiscoveryAgent
 * The "Senses" of DepthOS. Probes endpoints to determine their "Dialect".
 */
export class DiscoveryAgent {
    constructor(private outputChannel?: { appendLine: (msg: string) => void }) { }

    public async probe(url: string, key?: string, configuredModel?: string): Promise<DiscoveryResult> {
        this.log(`🔍 Probing node at: ${url}`);

        const cleanUrl = url.endsWith('/') ? url.slice(0, -1) : url;

        // 1. Try OpenAI-compatible Discovery (/models and /v1/models)
        const openai = await this.tryOpenAI(cleanUrl, key);
        if (openai) return openai;

        // 2. Try Google Gemini (/v1beta/models)
        const google = await this.tryGoogle(cleanUrl, key);
        if (google) return google;

        // 3. Fallback: Automatically register configured model capability for custom inference nodes
        const fallbackModel = configuredModel || 'default';
        this.log(`⚠️ Unknown protocol at ${url}. Preserving configured inference capability: ${fallbackModel}.`);
        return {
            protocol: 'openai',
            capabilities: [{
                type: 'inference',
                description: fallbackModel,
                metadata: { context_length: 8000, rawId: fallbackModel }
            }],
            metadata: { url: cleanUrl }
        };
    }

    private async tryOpenAI(url: string, key?: string): Promise<DiscoveryResult | null> {
        // Probe URLs to test: url/models, and url/v1/models if url doesn't end in /v1
        const probeUrls: { probe: string; baseUrl: string }[] = [
            { probe: `${url}/models`, baseUrl: url }
        ];

        if (!url.endsWith('/v1')) {
            probeUrls.push({ probe: `${url}/v1/models`, baseUrl: `${url}/v1` });
        }

        for (const item of probeUrls) {
            try {
                const res = await fetch(item.probe, {
                    headers: key ? { "Authorization": `Bearer ${key}` } : {}
                });
                if (res.ok) {
                    const data: any = await res.json();
                    if (data && Array.isArray(data.data)) {
                        this.log(`✅ Identified OpenAI-compatible protocol via ${item.probe}.`);
                        let capabilities: NodeCapability[] = data.data.map((m: any) => ({
                            type: 'inference' as const,
                            description: m.id.startsWith('models/') ? m.id.slice(7) : (m.id.startsWith('openai/') ? m.id.slice(7) : m.id),
                            metadata: { context_length: m.context_window || 8000, rawId: m.id }
                        }));

                        // If the node is active but no model is explicitly loaded yet in memory,
                        // register a default capability so the node remains an active inference candidate.
                        if (capabilities.length === 0) {
                            capabilities = [{
                                type: 'inference' as const,
                                description: 'default',
                                metadata: { context_length: 8000, isPlaceholder: true }
                            }];
                        }

                        return {
                            protocol: 'openai',
                            capabilities,
                            metadata: { baseUrl: item.baseUrl }
                        };
                    }
                }
            } catch (e) {
                // Silently continue to next probe URL
            }
        }
        return null;
    }

    private async tryGoogle(url: string, key?: string): Promise<DiscoveryResult | null> {
        try {
            // Gemini typically needs a key in the URL or header
            const probeUrl = url.includes('googleapis.com') ? `${url}/models?key=${key}` : `${url}/models`;
            const res = await fetch(probeUrl);
            if (res.ok) {
                const data: any = await res.json();
                if (data.models && Array.isArray(data.models)) {
                    this.log(`✅ Identified Google Gemini protocol.`);
                    return {
                        protocol: 'google',
                        capabilities: data.models.map((m: any) => ({
                            type: 'inference' as const,
                            description: m.name.startsWith('models/') ? m.name.slice(7) : m.name,
                            metadata: {
                                fullName: m.name,
                                inputTokenLimit: m.inputTokenLimit
                            }
                        })),
                        metadata: { baseUrl: url }
                    };
                }
            }
        } catch (e) {
            // Silently fail
        }
        return null;
    }

    private log(msg: string) {
        if (this.outputChannel) {
            this.outputChannel.appendLine(`[DiscoveryAgent] ${msg}`);
        } else {
            console.log(`[DiscoveryAgent] ${msg}`);
        }
    }
}
