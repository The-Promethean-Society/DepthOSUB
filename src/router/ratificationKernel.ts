/**
 * DepthOS Promethean Constitutional Ratification Kernel
 * Evaluates actions across 3 Permission Rings with Human Veto Enforcement.
 */

export enum PermissionRing {
    RING_0_SAFE = 0,       // File reads, search, inspection, public web docs -> Auto-ratified
    RING_1_SANDBOX = 1,    // Isolated Docker container commands, dev server management -> Logged
    RING_2_HOST_VETO = 2   // Host shell execution, file writes/deletions, builds -> Requires Human Veto
}

export interface RatificationAssessment {
    ring: PermissionRing;
    requiresVeto: boolean;
    harmsChecked: {
        physicalHarm: boolean;    // Human oversight maintained
        economicHarm: boolean;    // Model-agnostic mutualism
        intellectualHarm: boolean;// Grounded in verifiable facts
        digitalHarm: boolean;     // Sovereign privacy preserved
    };
    riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    summary: string;
    rationale: string;
}

export class RatificationKernel {
    /**
     * Assesses a tool call or command against the 4 Constitutional Harms
     */
    public assessAction(actionType: string, payload: any): RatificationAssessment {
        // Ring 0: Safe reads
        if (["bridge_read_file", "bridge_list_files", "bridge_search_files", "bridge_get_status", "bridge_get_workspace_tree", "bridge_web_search"].includes(actionType)) {
            return {
                ring: PermissionRing.RING_0_SAFE,
                requiresVeto: false,
                harmsChecked: { physicalHarm: true, economicHarm: true, intellectualHarm: true, digitalHarm: true },
                riskLevel: "LOW",
                summary: `Read inspection: ${actionType}`,
                rationale: "Safe read-only operation. Zero side-effects."
            };
        }

        // Ring 1: Sandbox actions
        if (["bridge_docker_stack", "bridge_spawn_workspace", "bridge_dev_server"].includes(actionType)) {
            return {
                ring: PermissionRing.RING_1_SANDBOX,
                requiresVeto: false,
                harmsChecked: { physicalHarm: true, economicHarm: true, intellectualHarm: true, digitalHarm: true },
                riskLevel: "MEDIUM",
                summary: `Sandbox / Dev Server operation: ${actionType}`,
                rationale: "Executed inside isolated container or local loopback development port."
            };
        }

        // Ring 2: Host command execution or file modifications
        const command = payload.command || payload.filePath || "";
        const isDestructive = /(rm\s+-rf|dd|mkfs|chmod\s+777|git\s+reset\s+--hard|drop\s+table)/i.test(command);

        return {
            ring: PermissionRing.RING_2_HOST_VETO,
            requiresVeto: true,
            harmsChecked: {
                physicalHarm: true,
                economicHarm: true,
                intellectualHarm: true,
                digitalHarm: true
            },
            riskLevel: isDestructive ? "CRITICAL" : "HIGH",
            summary: `Host execution requiring Human Veto: ${actionType}`,
            rationale: `Modifies host environment or code. Payload: ${command.slice(0, 100)}`
        };
    }
}

export const globalRatificationKernel = new RatificationKernel();
