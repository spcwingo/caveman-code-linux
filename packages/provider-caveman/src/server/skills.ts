// The runtime chooses the skill roots for a session. Never search the host's home or cwd here.
import { constants } from "node:fs";
import { open, readdir, realpath, stat } from "node:fs/promises";
import { basename, isAbsolute, join, relative, sep, win32 } from "node:path";
import { parse } from "yaml";

interface Skill {
  readonly id: string;
  readonly directory: string;
  readonly description: string;
  readonly body: string;
}

export interface AgentEnvironment {
  readonly skills: readonly Skill[];
}

// Same file limit as the runtime's plugin loader.
const MAX_BYTES = 1024 * 1024;

function inside(directory: string, file: string): boolean {
  const rel = relative(directory, file);
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`);
}

/** A tool may read only a regular file inside the named skill, including after resolving links. */
export async function readAgentSkillResource(
  skill: Pick<Skill, "directory">,
  resource: string,
): Promise<string> {
  const { directory } = skill;
  if (win32.isAbsolute(resource) || resource.split(/[\\/]/).includes("..") || resource.includes("\0"))
    throw new Error("Invalid skill resource path");
  const path = await realpath(join(directory, resource));
  if (!inside(directory, path)) throw new Error("Resource escapes the skill directory");
  const before = await stat(path);
  if (!before.isFile() || before.size > MAX_BYTES) throw new Error("Invalid or oversized skill resource");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const after = await file.stat();
    if (after.dev !== before.dev || after.ino !== before.ino || after.size > MAX_BYTES)
      throw new Error("Skill resource changed during load");
    return await file.readFile("utf8");
  } finally {
    await file.close();
  }
}

function parseSkill(directory: string, markdown: string): Skill {
  const header = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*\r?$/m.exec(markdown);
  const block = header?.index === 0 ? header : undefined;
  const data: unknown = block ? parse(block[1]!, { maxAliasCount: 0 }) : undefined;
  const fields = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const id = (typeof fields.name === "string" && fields.name.trim()) || basename(directory);
  const description = typeof fields.description === "string" ? fields.description.trim().replace(/\s+/g, " ") : "";
  return { id, directory, description, body: markdown.slice(block?.[0].length ?? 0).trim() };
}

/** One level of skill folders per root, in runtime priority order. The first definition wins. */
export async function loadAgentEnvironment(roots: readonly string[]): Promise<AgentEnvironment> {
  const skills = new Map<string, Skill>();
  for (const root of roots) {
    if (!isAbsolute(root)) continue;
    const base = await realpath(root).catch(() => undefined);
    if (!base) continue;
    const entries = await readdir(base, { withFileTypes: true }).catch(() => []);
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith(".") || !(entry.isDirectory() || entry.isSymbolicLink())) continue;
      try {
        const directory = await realpath(join(base, entry.name));
        if (!inside(base, directory)) continue;
        const skill = parseSkill(directory, await readAgentSkillResource({ directory }, "SKILL.md"));
        if (/^[\w][\w:.-]*$/.test(skill.id) && !skills.has(skill.id)) skills.set(skill.id, skill);
      } catch {
        // A broken or unavailable skill must not prevent a chat from opening.
      }
    }
  }
  return { skills: [...skills.values()] };
}

export const renderAgentSkillsIndex = (skills: readonly Skill[]): string =>
  [
    "# Skills",
    "Before a task a skill covers, call load_skill with its name and follow the instructions. For linked resources, pass the same name and the relative resource path.",
    ...skills.map((skill) => `- ${skill.id}: ${skill.description}`),
  ].join("\n");

export function renderAgentSkillInvocation(environment: AgentEnvironment, id: string): string {
  const skill = environment.skills.find((entry) => entry.id === id);
  if (!skill) throw new Error(`Unknown skill ${JSON.stringify(id)}`);
  return `Apply explicitly invoked Agent Skill ${JSON.stringify(id)}.\n\n${skill.body}`;
}
