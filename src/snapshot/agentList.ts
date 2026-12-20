import { readFileSync } from "node:fs";
import path from "node:path";
import committed from "../../data/agents.json";
import { type Agent, parseAgentList } from "./agents";

/**
 * The agent list the web app uses: data/agents.json, bundled with the app,
 * so it needs no file at run time.
 *
 * TEST-ONLY: in fixture mode (see src/hyperliquid/fixtureMode.ts) the list
 * is <AUDIT_FIXTURES_DIR>/agents.json, the six recorded addresses.
 */
let cached: { source: string; agents: Agent[] } | undefined;

export function listedAgents(): Agent[] {
  // Read by name, so the platform can tell which variables a cached board depends on.
  const fixtures = process.env.AUDIT_FIXTURES_DIR;
  const source = fixtures === undefined || fixtures === "" ? "" : path.resolve(fixtures);
  if (cached?.source !== source) {
    const value: unknown =
      source === ""
        ? committed
        : JSON.parse(
            readFileSync(path.join(/* turbopackIgnore: true */ source, "agents.json"), "utf8"),
          );
    cached = { source, agents: parseAgentList(value) };
  }
  return cached.agents;
}

/** The list's entry for an address, when it is listed. */
export function listedAgent(address: string): Agent | null {
  const lower = address.toLowerCase();
  return listedAgents().find((agent) => agent.address === lower) ?? null;
}
