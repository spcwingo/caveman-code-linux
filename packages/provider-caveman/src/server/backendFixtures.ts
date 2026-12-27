// Test transports for BackendEnv. Production supplies its own tools-container transport.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

import type { ExecRequest, ExecResult, ExecutionBackend } from "./execution.ts";

function execute(request: ExecRequest): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(request.command, request.args, {
      cwd: request.cwd,
      env: request.env,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });
    let remaining = request.maxOutputBytes;
    let truncated = false;
    let timedOut = false;
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    const collect = (chunks: Buffer[]) => (chunk: Buffer) => {
      if (chunk.length > remaining) truncated = true;
      if (remaining <= 0) return;
      const bytes = chunk.subarray(0, remaining);
      chunks.push(bytes);
      remaining -= bytes.length;
    };
    child.stdout.on("data", collect(stdout));
    child.stderr.on("data", collect(stderr));
    const stop = () => {
      if (child.pid === undefined) return;
      try {
        if (process.platform === "win32") child.kill();
        else process.kill(-child.pid, "SIGKILL");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH") reject(error);
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, request.timeoutMs);
    request.signal?.addEventListener("abort", stop, { once: true });
    if (request.signal?.aborted) stop();
    child.once("error", reject);
    child.once("close", (code) => {
      clearTimeout(timer);
      request.signal?.removeEventListener("abort", stop);
      resolve({
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: Buffer.concat(stderr).toString("utf8"),
        code,
        timedOut,
        truncated,
      });
    });
  });
}

export const localExecutionBackend = (): ExecutionBackend => ({
  id: "local",
  exec: execute,
  readFile: async (path, options) => (await readFile(path)).subarray(0, options?.maxBytes),
  writeFile: (path, data) => writeFile(path, data),
});

export function httpExecutionBackend({ url, token }: { url: string; token: string }): ExecutionBackend {
  async function request<T>(route: string, body: unknown): Promise<T> {
    const response = await fetch(url + route, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      await response.body?.cancel();
      const code = response.status === 404 ? "ENOENT" : response.status === 422 ? "EISDIR" : "EIO";
      throw Object.assign(new Error(`${route} returned HTTP ${response.status}`), { code });
    }
    return (await response.json()) as T;
  }
  return {
    id: "http",
    async exec({ signal, ...params }) {
      signal?.throwIfAborted();
      const execId = randomUUID();
      const abort = () => void request("/cancel", { execId }).catch(() => undefined);
      signal?.addEventListener("abort", abort, { once: true });
      try {
        return await request<ExecResult>("/exec", { execId, ...params });
      } finally {
        signal?.removeEventListener("abort", abort);
      }
    },
    async readFile(path, options) {
      const { data } = await request<{ data: string }>("/read", { path, ...options });
      return Buffer.from(data, "base64");
    },
    async writeFile(path, data) {
      await request("/write", { path, data: Buffer.from(data).toString("base64") });
    },
  };
}
