/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";

import { CheckpointsService, RuntimePart } from "@noldova/checkpoints/runtime";
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { EventChannel, NotificationHandle, OwnedProcess, ProcessExit, type ProcessRequest, WorkTracker } from "@noldova/desktop.runtime";
import { FakeRuntimePartContext } from "@noldova/desktop.runtime/testing";

import { TemporaryDirectory } from "./temporary-directory.fixture.js";

export class CheckpointsModule implements AsyncDisposable {
  public readonly service: CheckpointsService;
  public readonly context: CheckpointsPartContext;
  private readonly part: RuntimePart;
  private readonly folder: TemporaryDirectory;

  private constructor(part: RuntimePart, context: CheckpointsPartContext, folder: TemporaryDirectory) {
    this.part = part;
    this.context = context;
    this.folder = folder;
    const service = context.services.get("checkpoints.service");
    if (!(service instanceof CheckpointsService))
      throw new Error("The checkpoints runtime part registered no checkpoints.service.");
    this.service = service;
  }

  public get services(): ReadonlyMap<string, object> {
    return this.context.services;
  }

  public static async startAsync(): Promise<CheckpointsModule> {
    const folder = new TemporaryDirectory();
    const context = new CheckpointsPartContext(folder.path);
    const part = new RuntimePart();
    await part.activateAsync(context);
    return new CheckpointsModule(part, context, folder);
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.part.deactivateAsync();
    await this.context.endProcessesAsync();
    this.folder[Symbol.dispose]();
  }
}

export class CheckpointsPartContext extends FakeRuntimePartContext {
  private static readonly FOLLOW_SETTING: string = "checkpoints.followIgnoreFiles";
  private static readonly SHARED_NAMES: readonly string[] = ["PATH", "TEMP", "TMP", "TMPDIR"];
  private static readonly POSIX_NAMES: readonly string[] = ["HOME", "LANG", "LC_ALL"];
  private static readonly WINDOWS_NAMES: readonly string[] =
    ["SystemRoot", "windir", "PATHEXT", "ComSpec", "USERPROFILE", "SystemDrive", "LOCALAPPDATA", "APPDATA", "ProgramData", "ProgramFiles"];

  public readonly lines: string[] = [];
  public readonly services: Map<string, object> = new Map();
  private readonly running: Set<OwnedProcess> = new Set();
  private readonly work: WorkTracker = new WorkTracker(() => undefined);
  private readonly awake: WorkTracker = new WorkTracker(() => undefined);

  public constructor(moduleFolder: string) {
    super();
    this.answer("moduleId", "checkpoints");
    this.answer("moduleFolder", moduleFolder);
    this.answer("beginWork", t => this.work.begin(t));
    this.answer("keepAwake", t => this.awake.begin(t));
    this.answer("declareEvent", () => new EventChannel(() => undefined, () => undefined));
    this.answer("postNotification", () => new NotificationHandle(crypto.randomUUID(), () => false, () => undefined));
    this.answer("publishService", (name, service) => {
      this.services.set(name, service);
    });
    this.answer("startProcessAsync", t => this.startAsync(t));
    this.answer("readEnvironmentAsync", () =>
      Promise.resolve(Object.fromEntries(Object.entries(process.env).filter((t): t is [string, string] => !Object.isUndefined(t[1])))));
    this.allow("registerMethod", "setLauncherEntries");
    this.log.answer("write", t => {
      this.lines.push(t);
    });
    this.settings.answer("isDeviceKnown", true);
    this.settings.answer("read", t => CheckpointsPartContext.settingOf(t));
    this.beStrict();
  }

  public async endProcessesAsync(): Promise<void> {
    await Promise.all([...this.running].map(t => t.stopAsync()));
  }

  private async startAsync(request: ProcessRequest): Promise<OwnedProcess> {
    request.signal?.throwIfAborted();
    const child = spawn(request.program, [...request.arguments], {
      cwd: request.workingFolder,
      env: CheckpointsPartContext.environmentOf(request),
      windowsHide: true
    });
    const stop = (): void => {
      child.kill();
    };
    request.signal?.addEventListener("abort", stop, { once: true });
    const exited = new Promise<ProcessExit>(resolve => child.once("close", (code, signal) => {
      request.signal?.removeEventListener("abort", stop);
      resolve(new ProcessExit(code, signal));
    }));
    await once(child, "spawn");
    const owned = new OwnedProcess(child, request.program, new Date(), exited, async () => {
      child.kill();
    });
    this.running.add(owned);
    void exited.then(() => this.running.delete(owned));
    return owned;
  }

  private static settingOf(name: string): JsonValue {
    if (name !== CheckpointsPartContext.FOLLOW_SETTING)
      throw new Error(`The checkpoints module declares no setting ${name}.`);
    return false;
  }

  private static environmentOf(request: ProcessRequest): NodeJS.ProcessEnv {
    const isWindows = process.platform === "win32";
    const same = (a: string, b: string): boolean => isWindows ? a.toUpperCase() === b.toUpperCase() : a === b;
    const environment: Record<string, string> = {};
    const set = (name: string, value: string): void => {
      for (const key of Object.keys(environment).filter(t => same(t, name)))
        delete environment[key];
      environment[name] = value;
    };
    const names = [...CheckpointsPartContext.SHARED_NAMES, ...isWindows ? CheckpointsPartContext.WINDOWS_NAMES : CheckpointsPartContext.POSIX_NAMES];
    for (const name of [...names, ...request.inherit]) {
      const value = Object.entries(process.env).find(([key]) => same(key, name))?.[1];
      if (!Object.isUndefined(value))
        set(name, value);
    }
    for (const [name, value] of Object.entries(request.environment))
      set(name, value);
    return environment;
  }
}
