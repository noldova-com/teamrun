/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

import { LocalEndpoint } from "../../models/local-endpoint.js";
import { ProcessCommand } from "../../models/process-command.js";
import { Resources } from "../../resources.js";
import { FailureDescriber } from "../failure-describer.js";
import type { CommandRunner } from "../process/command-runner.js";
import type { StartedProcess } from "../process/started-process.js";
import { LocalModelFacts } from "./local-model-facts.js";
import { LocalResources } from "./local-resources.js";
import type { LocalSources } from "./local-sources.js";
import type { LocalThinking } from "./local-thinking.js";

export class LlamaServerProcess {
  public readonly endpoint: LocalEndpoint;
  public readonly file: string;
  public readonly contextSize: number;
  public readonly vision: boolean;
  public readonly thinking: LocalThinking;
  private readonly child: StartedProcess;

  private constructor(child: StartedProcess, endpoint: LocalEndpoint, file: string, contextSize: number, vision: boolean,
    thinking: LocalThinking) {
    this.child = child;
    this.endpoint = endpoint;
    this.file = file;
    this.contextSize = contextSize;
    this.vision = vision;
    this.thinking = thinking;
  }

  public get isRunning(): boolean {
    return !this.child.hasExited;
  }

  public static async endLeftoverAsync(pidFile: string, platform: string, environment: NodeJS.ProcessEnv, runner: CommandRunner): Promise<void> {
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
      const query = platform === LocalResources.windowsPlatform
        ? new ProcessCommand(Resources.powershellExecutable, ["-NoProfile", "-NonInteractive", "-Command", LocalResources.formatCommandLineQuery(pid)])
        : new ProcessCommand(Resources.psExecutable, ["-p", String(pid), "-o", "args="]);
      const listed = await runner.run(query, environment, LocalResources.leftoverTimeout);
      if (listed.succeeded && listed.stdout.includes(keyFile))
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
    await LlamaServerProcess.endLeftoverAsync(pidFile, sources.platform, sources.environment, sources.runner);
    const keyFolder = mkdtempSync(join(dirname(pidFile), LocalResources.keyFolderPrefix));
    try {
      const key = randomBytes(LocalResources.keyBytes).toString("hex");
      const keyFile = join(keyFolder, LocalResources.keyFileName);
      await LlamaServerProcess.writeKeyAsync(keyFolder, keyFile, key, sources);
      const args = [...command.arguments, "--model", modelFile, "--host", LocalResources.loopback, "--port", LocalResources.anyPort, "--ctx-size",
        String(contextSize), "--checkpoint-min-step", String(LocalResources.checkpointStep), "--threads", String(LocalResources.serverThreads),
        LocalResources.keyFileFlag, keyFile, ...LocalResources.serverFlags, ...Object.isNull(projectorFile) ? [] : ["--mmproj", projectorFile]];
      const child = LlamaServerProcess.startServer(sources, new ProcessCommand(command.executable, args));
      child.stdin.end();
      return await LlamaServerProcess.waitAsync(child, key, modelFile, contextSize, projectorFile, sources.startTimeout, signal);
    }
    finally {
      rmSync(keyFolder, { recursive: true, force: true });
    }
  }

  public stopAsync(): Promise<void> {
    return this.child.stopAsync();
  }

  private static async waitAsync(child: StartedProcess, key: string, modelFile: string, contextSize: number, projectorFile: string | null,
    timeout: number, signal: AbortSignal): Promise<LlamaServerProcess> {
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
      child.once(Resources.exitEvent, (code: number | null) =>
        resolve(() => LocalResources.formatServerEnded(code, log.trim().split("\n").slice(-3).join(" | "))));
      child.once(Resources.errorEvent, (error: Error) => resolve(() => LocalResources.formatServerFailed(error.message)));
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
          const thinking = await LocalModelFacts.readThinkingAsync(endpoint, modelFile, signal);
          signal.throwIfAborted();
          return new LlamaServerProcess(child, endpoint, modelFile, contextSize, vision, thinking);
        }
        if (Date.now() - started > timeout)
          throw new Error(LocalResources.formatServerSlow(timeout / 1000));
      }
    }
    catch (error) {
      child.kill();
      throw error;
    }
  }

  private static async writeKeyAsync(folder: string, file: string, key: string, sources: LocalSources): Promise<void> {
    if (sources.platform === LocalResources.windowsPlatform) {
      const granted = await sources.runner.run(new ProcessCommand(LocalResources.icaclsExecutable,
        [folder, "/inheritance:r", "/grant:r", LocalResources.formatOwnerOnly(userInfo().username)]), sources.environment, LocalResources.leftoverTimeout);
      if (!granted.succeeded)
        throw new Error(LocalResources.formatKeyFolderUnguarded(granted.output));
    }
    writeFileSync(file, key, { mode: LocalResources.keyFileMode, flag: LocalResources.newFileFlag });
  }

  private static environmentOf(environment: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    return Object.fromEntries(Object.entries(environment).filter(([name]) => LocalResources.serverVariables.includes(name.toUpperCase())));
  }

  private static startServer(sources: LocalSources, command: ProcessCommand): StartedProcess {
    try {
      return sources.starter.start(command, LlamaServerProcess.environmentOf(sources.environment), dirname(command.executable));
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
