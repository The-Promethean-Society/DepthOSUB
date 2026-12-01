/**
 * DepthOS Cognitive Router
 * Asymmetric Tiering: Local Neural Reflex (LM Studio) <-> Frontier Cloud Architect
 */

import fetch from "node-fetch";
import { globalPrivacyShield, SanitizeResult } from "./privacyShield.js";
import { sanitizeMessages } from "../interpreter/sanitizer.js";

export interface ModelInfo {
    id: string;
    object: string;
    owned_by: string;
}

export interface InferenceResult {
    content: string;
    model: string;
    tier: "LOCAL_REFLEX" | "FRONTIER_STRATEGIC";
    latencyMs: number;
    tokensUsed?: {
        prompt: number;
        completion: number;
        total: number;
    };
    redactionsApplied?: number;
}

export class CognitiveRouter {
    private lmStudioUrl: string;

    constructor(lmStudioUrl = process.env.LM_STUDIO_URL || process.env.LOCAL_INFERENCE_URL || "http://127.0.0.1:1234/v1") {
        this.lmStudioUrl = lmStudioUrl.endsWith("/") ? lmStudioUrl.slice(0, -1) : lmStudioUrl;
    }

    public setLMStudioUrl(url: string) {
        this.lmStudioUrl = url.endsWith("/") ? url.slice(0, -1) : url;
    }

    /**
     * Check if LM Studio is responding and list currently loaded models
     */
    public async getLoadedLocalModels(): Promise<ModelInfo[]> {
        const urlsToTry = [this.lmStudioUrl];
        if (this.lmStudioUrl.includes('localhost')) {
            urlsToTry.push(this.lmStudioUrl.replace('localhost', '127.0.0.1'));
        } else if (this.lmStudioUrl.includes('127.0.0.1')) {
            urlsToTry.push(this.lmStudioUrl.replace('127.0.0.1', 'localhost'));
        }

        for (const url of urlsToTry) {
            try {
                const endpoint = url.endsWith('/models') ? url : `${url}/models`;
                const res = await fetch(endpoint, { method: "GET" });
                if (res.ok) {
                    const data: any = await res.json();
                    if (data && Array.isArray(data.data)) {
                        this.lmStudioUrl = url;
                        return data.data;
                    }
                }
            } catch {
                // Try next URL
            }
        }
        return [];
    }

    /**
     * Classifies a task based on complexity, size, and urgency
     */
    public classifyTask(prompt: string): "LOCAL_REFLEX" | "FRONTIER_STRATEGIC" {
        const lower = prompt.toLowerCase();
        
        // Complex architectural signals -> Frontier Cloud
        const strategicSignals = [
            "architecture", "system design", "refactor whole", "full-stack blueprint",
            "cross-file dependency", "security audit", "constitutional review"
        ];
        if (strategicSignals.some(s => lower.includes(s)) || prompt.length > 6000) {
            return "FRONTIER_STRATEGIC";
        }

        // Local reflex handles completions, syntax fixes, lints, commit messages, single functions
        return "LOCAL_REFLEX";
    }

    /**
     * Run inference locally via LM Studio
     */
    public async inferLocal(
        messages: Array<{ role: string; content: string }>,
        modelOverride?: string,
        maxTokens = 2048
    ): Promise<InferenceResult> {
        const start = Date.now();
        const models = await this.getLoadedLocalModels();
        if (models.length === 0) {
            throw new Error(`LM Studio is not reachable at ${this.lmStudioUrl} or has no models loaded.`);
        }

        const model = modelOverride || models[0].id;
        const sanitizedMessages = sanitizeMessages(messages);

        const response = await fetch(`${this.lmStudioUrl}/chat/completions`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                model,
                messages: sanitizedMessages,
                max_tokens: maxTokens,
                temperature: 0.2
            })
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`LM Studio error (${response.status}): ${error}`);
        }

        const data: any = await response.json();
        const content = data.choices?.[0]?.message?.content || "";
        const usage = data.usage;

        return {
            content,
            model,
            tier: "LOCAL_REFLEX",
            latencyMs: Date.now() - start,
            tokensUsed: usage ? {
                prompt: usage.prompt_tokens || 0,
                completion: usage.completion_tokens || 0,
                total: usage.total_tokens || 0
            } : undefined
        };
    }

    /**
     * Run smart routing with Privacy Shield:
     * If local reflex, queries LM Studio directly.
     * If strategic, sanitizes prompt with Privacy Shield before passing to cloud model handler.
     */
    public async routePrompt(
        prompt: string,
        systemPrompt: string,
        cloudCaller?: (sanitizedPrompt: string, system: string) => Promise<string>
    ): Promise<InferenceResult> {
        const tier = this.classifyTask(prompt);

        // Try local reflex if classified local or if no cloudCaller provided
        if (tier === "LOCAL_REFLEX" || !cloudCaller) {
            try {
                return await this.inferLocal([
                    { role: "system", content: systemPrompt },
                    { role: "user", content: prompt }
                ]);
            } catch (err) {
                // If local fails but cloud caller is available, fall through to cloud
                if (!cloudCaller) throw err;
            }
        }

        // Strategic Tier with Privacy Shield
        const start = Date.now();
        const shieldResult: SanitizeResult = globalPrivacyShield.sanitize(prompt);
        const cloudResponse = await cloudCaller(shieldResult.sanitized, systemPrompt);
        const restoredContent = shieldResult.restore(cloudResponse);

        return {
            content: restoredContent,
            model: "frontier-ensemble",
            tier: "FRONTIER_STRATEGIC",
            latencyMs: Date.now() - start,
            redactionsApplied: shieldResult.redactionCount
        };
    }
}

export const globalCognitiveRouter = new CognitiveRouter();
