/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomBytes } from "node:crypto";
import { mkdir, rename } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import type { Writable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";

import "@noldova/context.core";

import { ProcessRunner } from "../processes/process-runner.ts";
import { TemporaryFolder } from "../processes/temporary-folder.ts";
import { ApartKeychain } from "./apart-keychain.ts";
import { StartedApp } from "./started-app.ts";
import { UnpackedApp } from "./unpacked-app.ts";
import { UpdateCheckOptions } from "./update-check-options.ts";
import { UpdateCheckException } from "./update-check.exception.ts";

export class UpdateCheck {
  private static readonly USAGE: string = "Usage, on a Mac: npm run check:update -- <the last release's .pkg> <the new .pkg>\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly STOPPED_EXIT_CODE: number = 130;
  private static readonly STOP_SIGNALS: readonly NodeJS.Signals[] = ["SIGINT", "SIGTERM"];
  private static readonly MAC: string = "darwin";
  private static readonly WORK_PREFIX: string = "teamrun-update-";
  private static readonly READ_LIMIT: number = 60_000;
  private static readonly REQUEST_LIMIT: number = 5_000;
  private static readonly PAUSE: number = 500;
  private static readonly ACCEPTED: number = 200;
  private static readonly REFUSED: number = 401;

  private readonly runner: ProcessRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly output: Writable;
  private readonly stop: AbortController = new AbortController();

  public constructor(runner: ProcessRunner, environment: NodeJS.ProcessEnv, output: Writable) {
    this.runner = runner;
    this.environment = environment;
    this.output = output;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const options = UpdateCheckOptions.parse(args, process.cwd());
    if (Object.isNull(options) || process.platform !== UpdateCheck.MAC) {
      this.output.write(UpdateCheck.USAGE);
      return UpdateCheck.USAGE_EXIT_CODE;
    }
    const stop = (): void => this.stop.abort();
    for (const signal of UpdateCheck.STOP_SIGNALS)
      process.on(signal, stop);
    try {
      return await this.checkInFolderAsync(options);
    }
    finally {
      for (const signal of UpdateCheck.STOP_SIGNALS)
        process.off(signal, stop);
    }
  }

  private async checkInFolderAsync(options: UpdateCheckOptions): Promise<number> {
    const folders = new TemporaryFolder();
    const work = await folders.createAsync(process.platform, UpdateCheck.WORK_PREFIX);
    try {
      await this.checkAsync(options, work);
      this.log("PASSED: the updated TeamRun read the key without a question.");
      return 0;
    }
    catch (error) {
      if (this.stop.signal.aborted) {
        this.log("STOPPED: the check says nothing about the update.");
        return UpdateCheck.STOPPED_EXIT_CODE;
      }
      if (!(error instanceof UpdateCheckException))
        throw error;
      this.log(`FAILED: ${error.message}`);
      return 1;
    }
    finally {
      await folders.removeAsync(work);
    }
  }

  private async checkAsync(options: UpdateCheckOptions, work: string): Promise<void> {
    const unpacking = [UnpackedApp.unpackAsync(this.runner, options.released, path.join(work, "released")),
      UnpackedApp.unpackAsync(this.runner, options.next, path.join(work, "next"))] as const;
    await Promise.allSettled(unpacking);
    const [released, next] = await Promise.all(unpacking);
    this.log(`updating TeamRun ${released.version} to ${next.version}, both signed and notarized`);
    if (!next.signature.equals(released.signature))
      throw new UpdateCheckException("The two apps aren't signed by the same team under the same name, so the Keychain would ask the person.");
    const keychain = await ApartKeychain.createAsync(this.runner, path.join(work, "home"), this.environment);
    for (const folder of ["data", "device"])
      await mkdir(path.join(work, folder));
    const bundle = path.join(work, path.basename(released.bundle));
    const key = `made-up-${randomBytes(24).toString("base64url")}`;
    const port = await UpdateCheck.findPortAsync();

    await rename(released.bundle, bundle);
    await this.whileStartedAsync(bundle, work, keychain, async app => {
      await app.callAsync([
        { method: "desktop.saveSecret", payload: { name: "teamrun.outsideToken", value: key } },
        { method: "desktop.setSetting", payload: { name: "teamrun.outsidePort", value: port } },
        { method: "desktop.setSetting", payload: { name: "teamrun.outsideSessions", value: true } }
      ]);
      await this.requireKeyAsync(port, key, released.version);
      await keychain.requireEntryAsync();
    });
    await rename(bundle, released.bundle);
    await rename(next.bundle, bundle);
    await this.whileStartedAsync(bundle, work, keychain, () => this.requireKeyAsync(port, key, next.version));
    await keychain.requireOwnUntouchedAsync();
  }

  private async whileStartedAsync(bundle: string, work: string, keychain: ApartKeychain, use: (app: StartedApp) => Promise<void>): Promise<void> {
    this.stop.signal.throwIfAborted();
    const app = new StartedApp(this.runner, bundle, work, keychain.environment, this.stop.signal);
    try {
      await use(app);
      await app.quitAsync();
    }
    finally {
      await app.endAsync();
    }
  }

  private async requireKeyAsync(port: number, key: string, version: string): Promise<void> {
    const began = Date.now();
    while (await UpdateCheck.askAsync(port, key) !== UpdateCheck.ACCEPTED) {
      if (Date.now() - began > UpdateCheck.READ_LIMIT)
        throw new UpdateCheckException(`TeamRun ${version} didn't read the key within ${UpdateCheck.READ_LIMIT / 1000} seconds; the Keychain may be asking a question.`);
      await delay(UpdateCheck.PAUSE, undefined, { signal: this.stop.signal });
    }
    this.log(`TeamRun ${version} has the key after ${Math.round((Date.now() - began) / 100) / 10} seconds`);
    if (await UpdateCheck.askAsync(port, `${key}-other`) !== UpdateCheck.REFUSED)
      throw new UpdateCheckException(`TeamRun ${version} takes another key too, so the check proves nothing.`);
  }

  private static async askAsync(port: number, key: string): Promise<number | null> {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/mcp`, { method: "POST", signal: AbortSignal.timeout(UpdateCheck.REQUEST_LIMIT),
        headers: { "authorization": `Bearer ${key}`, "content-type": "application/json", "accept": "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) });
      await response.body?.cancel();
      return response.status;
    }
    catch {
      return null;
    }
  }

  private static findPortAsync(): Promise<number> {
    return new Promise((resolve, reject) => {
      const server = createServer();
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        server.close(() => !Object.isNull(address) && !Object.isString(address) ? resolve(address.port) : reject(new UpdateCheckException("This Mac has no free port.")));
      });
    });
  }

  private log(text: string): void {
    this.output.write(`[${new Date().toISOString().slice(11, 19)}] ${text}\n`);
  }
}

if (import.meta.main)
  process.exitCode = await new UpdateCheck(new ProcessRunner(), process.env, process.stdout).runAsync(process.argv.slice(2));
