import type { ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { RpcInput } from "@getpaseo/plugin";
import { spawnProcess, terminateProcess } from "@getpaseo/plugin/server";
import type { openReviewRpc, rememberTabRpc } from "../shared/open-review";

const START_TIMEOUT_MS = 10_000;
const STOP_TIMEOUT_MS = 2_000;
const INSTALL_HINT = "Run `make install` in the Changes Quiz repository";

interface ReviewServer {
  workspaceId: string;
  agentId?: string;
  child: ChildProcess;
  url: Promise<string>;
  tabId?: string;
}

/** One `changes-quiz --embedded` process per workspace and agent. */
export class ReviewServers {
  private readonly servers = new Map<string, ReviewServer>();

  async open({ workspaceId, directory, agentId }: RpcInput<typeof openReviewRpc>) {
    const key = serverKey(workspaceId, agentId);
    const server = this.servers.get(key) ?? this.start(key, { workspaceId, directory, agentId });
    const url = await server.url;
    return {
      url: agentId ? `${url}/?paseoAgent=${encodeURIComponent(agentId)}` : url,
      tabId: server.tabId,
    };
  }

  rememberTab({ workspaceId, agentId, tabId }: RpcInput<typeof rememberTabRpc>) {
    const server = this.servers.get(serverKey(workspaceId, agentId));
    if (server) server.tabId = tabId;
  }

  stopAgent(agentId: string) {
    return this.stop((server) => server.agentId === agentId);
  }

  stopWorkspace(workspaceId: string) {
    return this.stop((server) => server.workspaceId === workspaceId);
  }

  stopAll() {
    return this.stop(() => true);
  }

  private start(key: string, { workspaceId, directory, agentId }: RpcInput<typeof openReviewRpc>) {
    // A daemon started inside tmux would otherwise send Neovim to that unrelated session.
    const { TMUX, TMUX_PANE, ...env } = process.env;
    const child = spawnProcess(findBinary(), ["--embedded"], { cwd: directory, env, stdio: "pipe" });
    const server: ReviewServer = { workspaceId, agentId, child, url: readUrl(child, directory) };
    const forget = () => {
      if (this.servers.get(key) === server) this.servers.delete(key);
    };
    child.once("exit", forget);
    server.url.catch(forget);
    this.servers.set(key, server);
    return server;
  }

  private async stop(matches: (server: ReviewServer) => boolean) {
    const stopping = [...this.servers].filter(([, server]) => matches(server));
    await Promise.all(
      stopping.map(([key, server]) => {
        this.servers.delete(key);
        return terminate(server.child);
      }),
    );
  }
}

function serverKey(workspaceId: string, agentId?: string) {
  return JSON.stringify([workspaceId, agentId ?? ""]);
}

function findBinary() {
  if (process.env.CHANGES_QUIZ_BIN) return process.env.CHANGES_QUIZ_BIN;
  const installed = join(homedir(), ".local", "bin", "changes-quiz");
  return existsSync(installed) ? installed : "changes-quiz";
}

function readUrl(child: ChildProcess, directory: string) {
  return new Promise<string>((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const fail = (reason: string) => {
      clearTimeout(timer);
      // The whole of stderr: a usage text can follow the line that names the cause.
      const output = stderr.replace(/^\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d /gm, "").trim();
      const outdated = output.includes("flag provided but not defined");
      reject(new Error(outdated ? INSTALL_HINT : output || reason));
    };
    const timer = setTimeout(() => {
      fail(`changes-quiz printed no address within ${START_TIMEOUT_MS / 1000} seconds`);
      void terminate(child);
    }, START_TIMEOUT_MS);

    const readStdout = (chunk: string) => {
      stdout += chunk;
      const url = stdout.match(/http:\/\/127\.0\.0\.1:\d+(?=\s)/)?.[0];
      if (!url) return;
      clearTimeout(timer);
      // Both streams keep flowing without listeners, so the child never blocks on a full pipe.
      child.stdout?.off("data", readStdout);
      child.stderr?.off("data", readStderr);
      resolve(url);
    };
    const readStderr = (chunk: string) => {
      stderr += chunk;
    };
    child.stdout?.setEncoding("utf8").on("data", readStdout);
    child.stderr?.setEncoding("utf8").on("data", readStderr);

    child.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") return fail(error.message);
      // A missing working directory fails with the same code as a missing binary.
      fail(existsSync(directory) ? INSTALL_HINT : `Workspace directory not found: ${directory}`);
    });
    // "close" rather than "exit", so that all of stderr has arrived.
    child.once("close", (code, signal) => fail(`changes-quiz exited with ${signal ?? `code ${code}`}`));
  });
}

async function terminate(child: ChildProcess) {
  if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once("exit", resolve));
  const force = setTimeout(() => void terminateProcess(child), STOP_TIMEOUT_MS);
  await terminateProcess(child, "SIGTERM");
  await exited;
  clearTimeout(force);
}
