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

import { Resources } from "../../resources.js";
import type { VoiceFolder } from "./voice-folder.js";

export class VoiceProcess {
  private readonly context: IRuntimePartContext;
  private readonly folder: VoiceFolder;
  private readonly onMessage: (message: JsonReader) => void;
  private readonly onEnded: () => void;
  private running: Promise<OwnedProcess> | null = null;
  private idle: NodeJS.Timeout | null = null;

  public constructor(context: IRuntimePartContext, folder: VoiceFolder, onMessage: (message: JsonReader) => void, onEnded: () => void) {
    this.context = context;
    this.folder = folder;
    this.onMessage = onMessage;
    this.onEnded = onEnded;
  }

  public async tellAsync(...messages: readonly JsonObject[]): Promise<void> {
    this.keep();
    this.running ??= this.startAsync();
    const started = await this.running;
    started.input.write(messages.map(t => `${JSON.stringify(t)}\n`).join(String.empty));
  }

  public async stopAsync(): Promise<void> {
    if (!Object.isNull(this.idle))
      clearTimeout(this.idle);
    this.idle = null;
    const running = this.running;
    this.running = null;
    if (!Object.isNull(running))
      await running.then(t => t.stopAsync(), () => null);
  }

  private keep(): void {
    if (!Object.isNull(this.idle))
      clearTimeout(this.idle);
    this.idle = setTimeout(() => void this.stopAsync(), Resources.voiceIdleMilliseconds);
    this.idle.unref();
  }

  private async startAsync(): Promise<OwnedProcess> {
    const engine = [path.join(import.meta.dirname, Resources.voiceEngineFile), this.folder.root];
    const isBoxed = process.platform === Resources.voiceBoxedPlatform;
    try {
      const started = await this.context.startProcessAsync(new ProcessRequest(isBoxed ? Resources.voiceBoxProgram : process.execPath,
        isBoxed ? [...Resources.voiceBoxArguments, process.execPath, ...engine] : engine, this.folder.root, { [Resources.runAsNodeVariable]: Resources.runAsNodeValue }));
      createInterface({ input: started.output }).on(Resources.voiceLineEvent, (t: string) => this.read(t));
      started.errors.resume();
      started.input.on(Resources.voiceErrorEvent, () => undefined);
      void started.exited.then(() => this.leave());
      return started;
    }
    catch (error) {
      this.leave();
      throw error;
    }
  }

  private read(line: string): void {
    let message: JsonReader;
    try {
      message = JsonReader.parse(line);
    }
    catch {
      void this.stopAsync();
      return;
    }
    this.keep();
    this.onMessage(message);
  }

  private leave(): void {
    this.running = null;
    this.onEnded();
  }
}
