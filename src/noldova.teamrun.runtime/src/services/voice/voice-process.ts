/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import { createInterface } from "node:readline";

import "@noldova/context.core";
import { JsonReader, type JsonObject } from "@noldova/context.json";
import { type IRuntimePartContext, type OwnedProcess, ProcessRequest } from "@noldova/desktop.runtime";
import { type ITimer, NodeTimer } from "@noldova/teamrun.core";
import { Deadline } from "@noldova/teamrun.providers";

import { Resources } from "../../resources.js";
import type { VoiceFolder } from "./voice-folder.js";
import { VoiceResources } from "./voice-resources.js";

export class VoiceProcess {
  private readonly context: IRuntimePartContext;
  private readonly folder: VoiceFolder;
  private readonly onMessage: (message: JsonReader) => void;
  private readonly onEnded: () => void;
  private readonly platform: NodeJS.Platform;
  private readonly idle: Deadline;
  private running: Promise<OwnedProcess> | null = null;
  private ending: Promise<void> = Promise.resolve();
  private starts: number = 0;

  public constructor(context: IRuntimePartContext, folder: VoiceFolder, onMessage: (message: JsonReader) => void, onEnded: () => void,
    timer: ITimer = new NodeTimer(), platform: NodeJS.Platform = process.platform) {
    this.context = context;
    this.folder = folder;
    this.onMessage = onMessage;
    this.onEnded = onEnded;
    this.platform = platform;
    this.idle = new Deadline(timer, VoiceResources.idleMilliseconds, () => void this.stopAsync());
  }

  public async tellAsync(...messages: readonly JsonObject[]): Promise<void> {
    this.idle.start();
    const started = await (this.running ??= this.startAsync(this.ending));
    started.input.write(messages.map(t => `${JSON.stringify(t)}\n`).join(String.empty));
  }

  public async stopAsync(): Promise<void> {
    this.idle.stop();
    const running = this.running;
    this.running = null;
    if (!Object.isNull(running)) {
      this.ending = running.then(async t => {
        await t.stopAsync();
        await t.exited;
      }).catch(() => undefined);
      this.onEnded();
    }
    await this.ending;
  }

  private async startAsync(ending: Promise<void>): Promise<OwnedProcess> {
    const start = ++this.starts;
    await ending;
    const engine = [path.join(import.meta.dirname, VoiceResources.engineFile), this.folder.root];
    const isBoxed = this.platform === VoiceResources.boxedPlatform;
    try {
      const started = await this.context.startProcessAsync(new ProcessRequest(isBoxed ? VoiceResources.boxProgram : process.execPath,
        isBoxed ? [...VoiceResources.boxArguments, process.execPath, ...engine] : engine, this.folder.root, { [Resources.runAsNodeVariable]: Resources.runAsNodeValue }));
      createInterface({ input: started.output }).on(VoiceResources.lineEvent, (t: string) => this.read(t, start));
      let length = 0;
      started.output.on(VoiceResources.dataEvent, (t: Buffer) => {
        const end = t.lastIndexOf(VoiceResources.lineEnd);
        length = end < 0 ? length + t.length : t.length - end - 1;
        if (length > VoiceResources.lineMost)
          this.end(start);
      });
      started.errors.resume();
      started.input.on(VoiceResources.errorEvent, () => undefined);
      void started.exited.then(() => this.leave(start));
      return started;
    }
    catch (error) {
      this.leave(start);
      throw error;
    }
  }

  private read(line: string, start: number): void {
    if (!this.isRunning(start))
      return;
    this.idle.start();
    try {
      this.onMessage(JsonReader.parse(line));
    }
    catch {
      this.end(start);
    }
  }

  private end(start: number): void {
    if (this.isRunning(start))
      void this.stopAsync();
  }

  private isRunning(start: number): boolean {
    return !Object.isNull(this.running) && start === this.starts;
  }

  private leave(start: number): void {
    if (!this.isRunning(start))
      return;
    this.idle.stop();
    this.running = null;
    this.onEnded();
  }
}
