/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { chmodSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export class LeftStagingFolders implements AsyncDisposable {
  public static readonly held: string = ".teamrun-staging-3";
  private static readonly NAMES: readonly string[] = [".teamrun-staging-1", ".teamrun-staging-2", LeftStagingFolders.held, ".teamrun-staging-4", ".teamrun-staging-5"];
  private static readonly HOLD: string = "process.stdout.write('held'); setTimeout(() => {}, 60000)";

  private readonly directory: string;
  private readonly holder: ChildProcess | null;

  private constructor(directory: string, holder: ChildProcess | null) {
    this.directory = directory;
    this.holder = holder;
  }

  public static get canHold(): boolean {
    return process.getuid?.() !== 0;
  }

  public static async leaveAsync(directory: string): Promise<LeftStagingFolders> {
    for (const name of LeftStagingFolders.NAMES) {
      mkdirSync(join(directory, name), { recursive: true });
      writeFileSync(join(directory, name, "download"), "left");
    }
    const held = join(directory, LeftStagingFolders.held);
    if (process.platform !== "win32") {
      chmodSync(held, 0o555);
      return new LeftStagingFolders(directory, null);
    }
    const holder = spawn(process.execPath, ["-e", LeftStagingFolders.HOLD], { cwd: held, stdio: ["ignore", "pipe", "ignore"] });
    await once(holder.stdout, "data");
    return new LeftStagingFolders(directory, holder);
  }

  public get names(): string {
    return readdirSync(this.directory).filter(t => t.startsWith(".teamrun-staging-")).join(",");
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    if (Object.isNull(this.holder))
      chmodSync(join(this.directory, LeftStagingFolders.held), 0o755);
    else {
      this.holder.kill();
      await once(this.holder, "exit");
    }
  }
}
