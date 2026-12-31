/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, realpathSync } from "node:fs";
import { isAbsolute, parse, relative, sep } from "node:path";

import { type IProcessStarter, NodeProcessStarter, type ProcessCommand, ProcessTerminator, Resources, type StartedProcess } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "./temporary-directory.fixture.js";

export class ProviderSandbox implements IProcessStarter, Disposable {
  private readonly home: TemporaryDirectory = new TemporaryDirectory();
  private readonly work: string;
  private readonly inner: IProcessStarter;
  public readonly environment: NodeJS.ProcessEnv;

  public constructor(directory: TemporaryDirectory, inner: IProcessStarter = new NodeProcessStarter(new ProcessTerminator(process.platform))) {
    this.work = realpathSync(directory.path);
    this.inner = inner;
    const home = this.home.path;
    const root = parse(home).root;
    const temp = this.home.resolve("temp");
    mkdirSync(temp);
    this.environment = {
      HOME: home, USERPROFILE: home, HOMEDRIVE: root.slice(0, -1), HOMEPATH: home.slice(root.length - 1),
      APPDATA: this.home.resolve("roaming"), LOCALAPPDATA: this.home.resolve("local"), TMPDIR: temp, TMP: temp, TEMP: temp,
      XDG_CONFIG_HOME: this.home.resolve("config"), XDG_DATA_HOME: this.home.resolve("data"), XDG_CACHE_HOME: this.home.resolve("cache")
    };
    for (const name of ["PATH", "SystemRoot", "WINDIR", "ComSpec", "PATHEXT", "LANG"])
      if (process.env[name] !== undefined)
        this.environment[name] = process.env[name];
  }

  public get homeDirectory(): string {
    return this.home.path;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null, signal: AbortSignal | null = null): StartedProcess {
    const folder = realpathSync(directory ?? this.work);
    const path = relative(this.work, folder);
    if (isAbsolute(path) || path === ".." || path.startsWith(`..${sep}`))
      throw new Error("A provider test tried to start outside its working folder.");
    const listing = command.executable === Resources.psExecutable || command.executable === Resources.powershellExecutable;
    const passed = listing ? { ...this.environment, ...Resources.processListEnvironment } : environment;
    if (passed["HOME"] !== this.homeDirectory || passed["USERPROFILE"] !== this.homeDirectory)
      throw new Error("A provider test tried to start without its own home.");
    return this.inner.start(command, passed, folder, signal);
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return Promise.resolve(own);
  }

  public [Symbol.dispose](): void {
    this.home[Symbol.dispose]();
  }
}
