import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { skillTool } from "./harness.ts";
import * as skills from "./skills.ts";

let root: string;
let directory: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "caveman-skills-"));
  directory = join(root, "team", "check");
  mkdirSync(join(directory, "references"), { recursive: true });
  writeFileSync(
    join(directory, "SKILL.md"),
    "---\nname: review\ndescription: >-\n  Check the diff\n  twice.\n---\nRead the source.",
  );
  writeFileSync(join(directory, "references", "rules.md"), "Check the tests.");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it("indexes only projected skills, keeping root priority and leaving the body out until invoked", async () => {
  const extra = join(root, "user");
  mkdirSync(join(extra, "review"), { recursive: true });
  writeFileSync(join(extra, "review", "SKILL.md"), "Shadowed skill");
  expect(await skills.loadAgentEnvironment([])).toEqual({ skills: [] });
  const environment = await skills.loadAgentEnvironment([join(root, "missing"), join(root, "team"), extra]);
  expect(environment.skills).toHaveLength(1);
  const index = skills.renderAgentSkillsIndex(environment.skills);
  expect(index).toContain("review: Check the diff twice.");
  expect(index).not.toContain("Read the source.");
  expect(skills.renderAgentSkillInvocation(environment, "review")).toContain("Read the source.");
  const tool = skillTool(skills, environment);
  const result = await tool.execute("read", { name: "review", resource: "references/rules.md" });
  expect(result.content).toEqual([{ type: "text", text: "Check the tests." }]);
});

it("rejects absolute paths, traversal, directories and oversized resources", async () => {
  const environment = await skills.loadAgentEnvironment([join(root, "team")]);
  const tool = skillTool(skills, environment);
  writeFileSync(join(directory, "large"), Buffer.alloc(1024 * 1024 + 1));
  writeFileSync(join(root, "team", "other.txt"), "Outside");
  for (const resource of ["../other.txt", "..\\other.txt", join(directory, "SKILL.md"), "references", "large"]) {
    await expect(tool.execute("read", { name: "review", resource })).rejects.toThrow();
  }
});

it.skipIf(process.platform === "win32")("rejects escaping links during discovery and when loading linked resources", async () => {
  const team = join(root, "team");
  const outside = join(root, "outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "SKILL.md"), "Outside");
  symlinkSync(outside, join(team, "whole-skill"));
  mkdirSync(join(team, "entry"));
  symlinkSync(join(outside, "SKILL.md"), join(team, "entry", "SKILL.md"));
  const environment = await skills.loadAgentEnvironment([team]);
  expect(environment.skills.map((skill) => skill.id)).toEqual(["review"]);
  const tool = skillTool(skills, environment);
  symlinkSync(outside, join(directory, "escape"));
  await expect(tool.execute("read", { name: "review", resource: "escape/SKILL.md" })).rejects.toThrow(/escapes/);
  symlinkSync(join(directory, "references", "rules.md"), join(directory, "link"));
  const result = await tool.execute("read", { name: "review", resource: "link" });
  expect(result.content).toEqual([{ type: "text", text: "Check the tests." }]);
});
