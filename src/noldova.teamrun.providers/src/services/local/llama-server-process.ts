/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, type ChildProcessByStdio, execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, parse } from "node:path";
import type { Readable } from "node:stream";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

import { LocalEndpoint } from "../../models/local-endpoint.js";
import { FailureDescriber } from "../failure-describer.js";
import { LocalResources } from "./local-resources.js";
import type { LocalSources } from "./local-sources.js";

export class LlamaServerProcess {
  public readonly endpoint: LocalEndpoint;
  public readonly file: string;
  public readonly contextSize: number;
  public vision: boolean = false;
  private readonly child: ChildProcess;
  private readonly pidFile: string;

  private constructor(child: ChildProcess, endpoint: LocalEndpoint, file: string, contextSize: number, pidFile: string) {
    this.child = child;
    this.endpoint = endpoint;
    this.file = file;
    this.contextSize = contextSize;
    this.pidFile = pidFile;
  }

  public get isRunning(): boolean {
    return this.child.exitCode === null && this.child.signalCode === null;
  }

  public static endLeftover(pidFile: string, platform: string, executable: string): void {
    if (!existsSync(pidFile))
      return;
    const pid = Number(readFileSync(pidFile, "utf8").trim());
    rmSync(pidFile, { force: true });
    if (!Number.isInteger(pid) || pid <= 0)
      return;
    try {
      const listed = platform === LocalResources.windowsPlatform
        ? execFileSync("tasklist", ["/FI", `PID eq ${String(pid)}`, "/FO", "CSV", "/NH"], { encoding: "utf8", windowsHide: true })
        : execFileSync("ps", ["-p", String(pid), "-o", "comm="], { encoding: "utf8" });
      if (listed.toLowerCase().includes(parse(executable).name.toLowerCase()))
        process.kill(pid);
    }
    catch {
      return;
    }
  }

  public static async startAsync(sources: LocalSources, modelFile: string, projectorFile: string | null, contextSize: number,
    signal: AbortSignal): Promise<LlamaServerProcess> {
    const command = sources.serverCommand;
    const pidFile = sources.pidFile;
    if (!existsSync(command.executable))
      throw new Error(LocalResources.formatServerMissing(command.executable));
    LlamaServerProcess.endLeftover(pidFile, sources.platform, command.executable);
    const port = await LlamaServerProcess.freePortAsync();
    const key = randomBytes(LocalResources.keyBytes).toString("hex");
    const keyFile = join(dirname(pidFile), LocalResources.keyFileName);
    mkdirSync(dirname(pidFile), { recursive: true });
    writeFileSync(keyFile, key, { mode: LocalResources.keyFileMode });
    try {
      const args = [...command.arguments, "--model", modelFile, "--host", LocalResources.loopback, "--port", String(port), "--ctx-size",
        String(contextSize), "--checkpoint-min-step", String(LocalResources.checkpointStep), "--threads", String(LocalResources.serverThreads),
        LocalResources.keyFileFlag, keyFile, ...LocalResources.serverFlags, ...Object.isNull(projectorFile) ? [] : ["--mmproj", projectorFile]];
      const child = LlamaServerProcess.spawnServer(command.executable, args, sources.environment);
      if (!Object.isUndefined(child.pid))
        writeFileSync(pidFile, String(child.pid));
      const endpoint = new LocalEndpoint(`http://${LocalResources.loopback}:${String(port)}`, key);
      const server = new LlamaServerProcess(child, endpoint, modelFile, contextSize, pidFile);
      await LlamaServerProcess.waitAsync(server, child, projectorFile, signal);
      return server;
    }
    finally {
      rmSync(keyFile, { force: true });
    }
  }

  public stop(): void {
    if (this.isRunning)
      this.child.kill();
    rmSync(this.pidFile, { force: true });
  }

  private static async waitAsync(server: LlamaServerProcess, child: ChildProcessByStdio<null, null, Readable>, projectorFile: string | null,
    signal: AbortSignal): Promise<void> {
    let log = String.empty;
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (text: string) => {
      log = (log + text).slice(-4000);
    });
    const ended = new Promise<() => string>(resolve => {
      child.once("exit", code => resolve(() => LocalResources.formatServerEnded(code, log.trim().split("\n").slice(-3).join(" | "))));
      child.once("error", error => resolve(() => LocalResources.formatServerFailed(error.message)));
    });
    const started = Date.now();
    try {
      for (;;) {
        signal.throwIfAborted();
        const reason = await Promise.race([ended, new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), LocalResources.healthInterval))]);
        if (!Object.isUndefined(reason))
          throw new Error(reason());
        const health = await fetch(`${server.endpoint.address}${LocalResources.healthPath}`).then(t => t.status, () => 0);
        if (health === 200) {
          server.vision = !Object.isNull(projectorFile) && await LlamaServerProcess.seesImagesAsync(server.endpoint);
          return;
        }
        if (Date.now() - started > LocalResources.startTimeout)
          throw new Error(LocalResources.formatServerSlow(LocalResources.startTimeout / 1000));
      }
    }
    catch (error) {
      server.stop();
      throw error;
    }
  }

  private static spawnServer(executable: string, args: readonly string[], environment: NodeJS.ProcessEnv): ChildProcessByStdio<null, null, Readable> {
    try {
      return spawn(executable, args, { cwd: dirname(executable), env: environment, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    }
    catch (error) {
      throw new Error(LocalResources.formatServerFailed(FailureDescriber.describe(error)), { cause: error });
    }
  }

  private static async seesImagesAsync(endpoint: LocalEndpoint): Promise<boolean> {
    try {
      const props = JsonReader.parse(await (await fetch(`${endpoint.address}${LocalResources.propsPath}`, { headers: endpoint.headers })).text());
      if (!props.hasField(LocalResources.llamaModalitiesField))
        return false;
      const modalities = props.readObject(LocalResources.llamaModalitiesField);
      return modalities.hasField(LocalResources.llamaVisionField) && modalities.readValue(LocalResources.llamaVisionField) === true;
    }
    catch {
      return false;
    }
  }

  private static freePortAsync(): Promise<number> {
    return new Promise((resolve, reject) => {
      const probe = createServer();
      probe.once("error", reject);
      probe.listen(0, LocalResources.loopback, () => {
        const port = JsonReader.fromValue(probe.address()).readInteger(LocalResources.portField);
        probe.close(() => resolve(port));
      });
    });
  }
}
