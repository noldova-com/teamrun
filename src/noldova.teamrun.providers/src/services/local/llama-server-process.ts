/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcessByStdio, execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { dirname, join } from "node:path";
import type { Readable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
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
  public readonly vision: boolean;
  private readonly child: ChildProcessByStdio<null, null, Readable>;
  private readonly pidFile: string;

  private constructor(child: ChildProcessByStdio<null, null, Readable>, endpoint: LocalEndpoint, file: string, contextSize: number, pidFile: string,
    vision: boolean) {
    this.child = child;
    this.endpoint = endpoint;
    this.file = file;
    this.contextSize = contextSize;
    this.pidFile = pidFile;
    this.vision = vision;
  }

  public get isRunning(): boolean {
    return LlamaServerProcess.runs(this.child);
  }

  public static endLeftover(pidFile: string, platform: string, environment: NodeJS.ProcessEnv): void {
    if (!existsSync(pidFile))
      return;
    const text = readFileSync(pidFile, "utf8");
    rmSync(pidFile, { force: true });
    try {
      const launch = JsonReader.parse(text);
      const pid = launch.readInteger(LocalResources.pidField);
      const keyFile = launch.readNonBlankString(LocalResources.keyFileField);
      if (pid <= 0)
        return;
      const listed = platform === LocalResources.windowsPlatform
        ? execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", LocalResources.formatCommandLineQuery(pid)],
          { encoding: "utf8", env: environment, timeout: LocalResources.leftoverTimeout, windowsHide: true })
        : execFileSync("ps", ["-p", String(pid), "-o", "args="], { encoding: "utf8", env: environment, timeout: LocalResources.leftoverTimeout });
      if (listed.includes(keyFile))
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
    mkdirSync(dirname(pidFile), { recursive: true });
    LlamaServerProcess.endLeftover(pidFile, sources.platform, sources.environment);
    const keyFolder = mkdtempSync(join(dirname(pidFile), LocalResources.keyFolderPrefix));
    try {
      const key = randomBytes(LocalResources.keyBytes).toString("hex");
      const keyFile = join(keyFolder, LocalResources.keyFileName);
      LlamaServerProcess.writeKey(keyFolder, keyFile, key, sources.platform);
      const args = [...command.arguments, "--model", modelFile, "--host", LocalResources.loopback, "--port", LocalResources.anyPort, "--ctx-size",
        String(contextSize), "--checkpoint-min-step", String(LocalResources.checkpointStep), "--threads", String(LocalResources.serverThreads),
        LocalResources.keyFileFlag, keyFile, ...LocalResources.serverFlags, ...Object.isNull(projectorFile) ? [] : ["--mmproj", projectorFile]];
      const child = LlamaServerProcess.spawnServer(command.executable, args, LlamaServerProcess.environmentOf(sources.environment));
      if (!Object.isUndefined(child.pid))
        writeFileSync(pidFile, JSON.stringify({ [LocalResources.pidField]: child.pid, [LocalResources.keyFileField]: keyFile }));
      return await LlamaServerProcess.waitAsync(child, key, modelFile, contextSize, pidFile, projectorFile, sources.startTimeout, signal);
    }
    finally {
      rmSync(keyFolder, { recursive: true, force: true });
    }
  }

  public stop(): void {
    LlamaServerProcess.end(this.child, this.pidFile);
  }

  private static async waitAsync(child: ChildProcessByStdio<null, null, Readable>, key: string, modelFile: string, contextSize: number, pidFile: string,
    projectorFile: string | null, timeout: number, signal: AbortSignal): Promise<LlamaServerProcess> {
    let log = String.empty;
    let port: string | null = null;
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (text: string) => {
      log = (log + text).slice(-LocalResources.serverLogLength);
      const listening = LocalResources.listeningPattern.exec(log);
      if (Object.isNull(port) && !Object.isNull(listening))
        port = String(listening[1]);
    });
    const ended = new Promise<() => string>(resolve => {
      child.once("exit", code => resolve(() => LocalResources.formatServerEnded(code, log.trim().split("\n").slice(-3).join(" | "))));
      child.once("error", error => resolve(() => LocalResources.formatServerFailed(error.message)));
    });
    const started = Date.now();
    try {
      for (;;) {
        signal.throwIfAborted();
        const reason = await Promise.race([ended, delay(LocalResources.healthInterval, undefined, { signal }).catch(LlamaServerProcess.nothing)]);
        signal.throwIfAborted();
        if (!Object.isUndefined(reason))
          throw new Error(reason());
        const endpoint = Object.isNull(port) ? null : new LocalEndpoint(`http://${LocalResources.loopback}:${port}`, key);
        if (!Object.isNull(endpoint) && await LlamaServerProcess.answersAsync(endpoint, signal)) {
          const vision = !Object.isNull(projectorFile) && await LlamaServerProcess.seesImagesAsync(endpoint, signal);
          signal.throwIfAborted();
          return new LlamaServerProcess(child, endpoint, modelFile, contextSize, pidFile, vision);
        }
        if (Date.now() - started > timeout)
          throw new Error(LocalResources.formatServerSlow(timeout / 1000));
      }
    }
    catch (error) {
      LlamaServerProcess.end(child, pidFile);
      throw error;
    }
  }

  private static end(child: ChildProcessByStdio<null, null, Readable>, pidFile: string): void {
    if (LlamaServerProcess.runs(child))
      child.kill();
    rmSync(pidFile, { force: true });
  }

  private static runs(child: ChildProcessByStdio<null, null, Readable>): boolean {
    return child.exitCode === null && child.signalCode === null;
  }

  private static writeKey(folder: string, file: string, key: string, platform: string): void {
    if (platform === LocalResources.windowsPlatform)
      execFileSync("icacls", [folder, "/inheritance:r", "/grant:r", LocalResources.formatOwnerOnly(userInfo().username)],
        { stdio: "ignore", windowsHide: true });
    writeFileSync(file, key, { mode: LocalResources.keyFileMode, flag: LocalResources.newFileFlag });
  }

  private static environmentOf(environment: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    return Object.fromEntries(Object.entries(environment).filter(([name]) => LocalResources.serverVariables.includes(name.toUpperCase())));
  }

  private static spawnServer(executable: string, args: readonly string[], environment: NodeJS.ProcessEnv): ChildProcessByStdio<null, null, Readable> {
    try {
      return spawn(executable, args, { cwd: dirname(executable), env: environment, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    }
    catch (error) {
      throw new Error(LocalResources.formatServerFailed(FailureDescriber.describe(error)), { cause: error });
    }
  }

  private static async answersAsync(endpoint: LocalEndpoint, signal: AbortSignal): Promise<boolean> {
    try {
      return (await fetch(`${endpoint.address}${LocalResources.healthPath}`, { redirect: LocalResources.noRedirects, signal })).status === 200;
    }
    catch {
      return false;
    }
  }

  private static async seesImagesAsync(endpoint: LocalEndpoint, signal: AbortSignal): Promise<boolean> {
    try {
      const answer = await fetch(`${endpoint.address}${LocalResources.propsPath}`, { headers: endpoint.headers, redirect: LocalResources.noRedirects, signal });
      const props = JsonReader.parse(await answer.text());
      if (!props.hasField(LocalResources.llamaModalitiesField))
        return false;
      const modalities = props.readObject(LocalResources.llamaModalitiesField);
      return modalities.hasField(LocalResources.llamaVisionField) && modalities.readValue(LocalResources.llamaVisionField) === true;
    }
    catch {
      return false;
    }
  }

  private static nothing(): undefined {
    return undefined;
  }
}
