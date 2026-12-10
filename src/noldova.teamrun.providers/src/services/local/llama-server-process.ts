/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, type ChildProcessByStdio, execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname } from "node:path";
import type { Readable } from "node:stream";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

import { LocalResources } from "./local-resources.js";

export class LlamaServerProcess {
  public readonly address: string;
  public readonly file: string;
  public readonly contextSize: number;
  public vision: boolean = false;
  private readonly child: ChildProcess;
  private readonly pidFile: string;

  private constructor(child: ChildProcess, address: string, file: string, contextSize: number, pidFile: string) {
    this.child = child;
    this.address = address;
    this.file = file;
    this.contextSize = contextSize;
    this.pidFile = pidFile;
  }

  public get isRunning(): boolean {
    return this.child.exitCode === null && this.child.signalCode === null;
  }

  public static endLeftover(pidFile: string): void {
    if (!existsSync(pidFile))
      return;
    const pid = Number(readFileSync(pidFile, "utf8").trim());
    rmSync(pidFile, { force: true });
    if (!Number.isInteger(pid) || pid <= 0)
      return;
    try {
      const listed = process.platform === "win32"
        ? execFileSync("tasklist", ["/FI", `PID eq ${String(pid)}`, "/FO", "CSV", "/NH"], { encoding: "utf8", windowsHide: true })
        : execFileSync("ps", ["-p", String(pid), "-o", "comm="], { encoding: "utf8" });
      if (listed.toLowerCase().includes(LocalResources.serverFilePosix))
        process.kill(pid);
    }
    catch {
      return;
    }
  }

  public static async startAsync(serverFile: string, pidFile: string, modelFile: string, projectorFile: string | null, contextSize: number,
    signal: AbortSignal): Promise<LlamaServerProcess> {
    if (!existsSync(serverFile))
      throw new Error(LocalResources.formatServerMissing(serverFile));
    LlamaServerProcess.endLeftover(pidFile);
    const port = await LlamaServerProcess.freePortAsync();
    const args = ["--model", modelFile, "--host", LocalResources.loopback, "--port", String(port), "--ctx-size", String(contextSize),
      "--checkpoint-min-step", String(LocalResources.checkpointStep), "--threads", String(LocalResources.serverThreads), ...LocalResources.serverFlags,
      ...Object.isNull(projectorFile) ? [] : ["--mmproj", projectorFile]];
    const child = LlamaServerProcess.spawnServer(serverFile, args);
    if (!Object.isUndefined(child.pid))
      writeFileSync(pidFile, String(child.pid));
    const server = new LlamaServerProcess(child, `http://${LocalResources.loopback}:${String(port)}`, modelFile, contextSize, pidFile);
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
        const health = await fetch(`${server.address}${LocalResources.healthPath}`).then(t => t.status, () => 0);
        if (health === 200) {
          server.vision = !Object.isNull(projectorFile) && await LlamaServerProcess.seesImagesAsync(server.address);
          return server;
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

  public stop(): void {
    if (this.isRunning)
      this.child.kill();
    rmSync(this.pidFile, { force: true });
  }

  private static spawnServer(serverFile: string, args: readonly string[]): ChildProcessByStdio<null, null, Readable> {
    try {
      return spawn(serverFile, args, { cwd: dirname(serverFile), stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    }
    catch (error) {
      throw new Error(LocalResources.formatServerFailed(error instanceof Error ? error.message : String(error)), { cause: error });
    }
  }

  private static async seesImagesAsync(address: string): Promise<boolean> {
    try {
      const props = JsonReader.parse(await (await fetch(`${address}${LocalResources.propsPath}`)).text());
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
        const address = probe.address();
        const port = Object.isNull(address) || Object.isString(address) ? 0 : address.port;
        probe.close(() => resolve(port));
      });
    });
  }
}
