import { z } from "zod";

/**
 * The agent list, data/agents.json (spec 06.1). Owned by Priyansh, reviewed
 * like code, and validated here: by `pnpm snapshot` before anything is
 * fetched, and in CI by tests/unit/snapshot/agents.test.ts.
 */

const ADDRESS = /^0x[0-9a-f]{40}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date written `YYYY-MM-DD`. */
export function isIsoDate(text: string): boolean {
  if (!ISO_DATE.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

const httpsUrl = z.string().refine((value) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}, "must be an https:// URL");

const nonEmpty = z
  .string()
  .refine((value) => value.trim() !== "" && value === value.trim(), "must not be empty or padded");

export const agentSchema = z.strictObject({
  /** The master, sub-account or vault address, never an agent wallet. Lower case. */
  address: z.string().regex(ADDRESS, "must be 0x plus 40 lower-case hex characters"),
  name: nonEmpty,
  kind: z.enum(["account", "vault"]),
  /** Omitted when there is no source: no source, no label. */
  aiClaim: z.strictObject({ source: httpsUrl, claimedBy: nonEmpty }).optional(),
  addedOn: z.string().refine(isIsoDate, "must be a date written YYYY-MM-DD"),
});

export type Agent = z.infer<typeof agentSchema>;

export const agentListSchema = z.array(agentSchema).superRefine((agents, context) => {
  const seen = new Map<string, number>();
  agents.forEach((agent, index) => {
    const first = seen.get(agent.address);
    if (first === undefined) {
      seen.set(agent.address, index);
      return;
    }
    context.addIssue({
      code: "custom",
      path: [index, "address"],
      message: `duplicate of entry ${first} (${agent.address})`,
    });
  });
});

export class AgentListError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`The agent list is not valid:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "AgentListError";
    this.problems = problems;
  }
}

/** Validates a parsed agents.json, or throws an AgentListError naming every problem. */
export function parseAgentList(value: unknown): Agent[] {
  const parsed = agentListSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  throw new AgentListError(
    parsed.error.issues.map((issue) => {
      const where = issue.path.length === 0 ? "list" : `entry ${issue.path.join(".")}`;
      return `${where}: ${issue.message}`;
    }),
  );
}
