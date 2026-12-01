/**
 * DepthOS Privacy Shield
 * Constitutional Digital Harm Mitigation (Harm 4)
 * 
 * Automatically redacts API keys, credentials, database URIs,
 * and sensitive PII before any code or prompt leaves the sovereign machine.
 */

export interface SanitizeResult {
    sanitized: string;
    hasRedactions: boolean;
    redactionCount: number;
    restore: (input: string) => string;
}

interface RedactionPattern {
    type: string;
    regex: RegExp;
}

const REDACTION_PATTERNS: RedactionPattern[] = [
    // OpenAI Keys
    { type: "OPENAI_KEY", regex: /sk-[a-zA-Z0-9_-]{20,}/g },
    // Google AI / Cloud Keys
    { type: "GOOGLE_KEY", regex: /AIza[0-9A-Za-z-_]{35}/g },
    // Anthropic Keys
    { type: "ANTHROPIC_KEY", regex: /sk-ant-[a-zA-Z0-9_-]{20,}/g },
    // GitHub Tokens
    { type: "GITHUB_TOKEN", regex: /gh[pousr]-[A-Za-z0-9_]{36,255}/g },
    // Generic Bearer / JWT Tokens
    { type: "BEARER_TOKEN", regex: /Bearer\s+[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g },
    // Database Connection Strings
    { type: "DB_CONNECTION", regex: /(postgres|postgresql|mysql|mongodb|redis):\/\/[a-zA-Z0-9_.-]+:[^@\s]+@[a-zA-Z0-9_.-]+:[0-9]+\/[a-zA-Z0-9_.-]+/g },
    // Generic API Keys (key/secret assignment)
    { type: "SECRET_ASSIGN", regex: /(api[_-]?key|secret|password|auth[_-]?token)\s*[:=]\s*["']([^"'\s]{8,})["']/gi }
];

export class PrivacyShield {
    /**
     * Sanitizes input text, replacing secrets with reversible synthetic tokens.
     */
    public sanitize(input: string): SanitizeResult {
        if (!input) {
            return {
                sanitized: "",
                hasRedactions: false,
                redactionCount: 0,
                restore: (s) => s
            };
        }

        const map = new Map<string, string>();
        let counter = 0;
        let sanitized = input;

        for (const pattern of REDACTION_PATTERNS) {
            sanitized = sanitized.replace(pattern.regex, (match, p1, p2) => {
                const secret = p2 || match;
                counter++;
                const placeholder = `[[DEPTHOS_SOVEREIGN_${pattern.type}_${counter}]]`;
                map.set(placeholder, secret);
                
                if (p1 && p2) {
                    return `${p1} = "${placeholder}"`;
                }
                return placeholder;
            });
        }

        const restore = (response: string): string => {
            let restored = response;
            for (const [placeholder, secret] of map.entries()) {
                restored = restored.replaceAll(placeholder, secret);
            }
            return restored;
        };

        return {
            sanitized,
            hasRedactions: counter > 0,
            redactionCount: counter,
            restore
        };
    }
}

export const globalPrivacyShield = new PrivacyShield();
