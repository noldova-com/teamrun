/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EventEmitter, once } from "node:events";
import { PassThrough, type Readable, type Writable } from "node:stream";

import "@noldova/context.core";
import { ProgramOutput } from "@noldova/teamrun.core";

import { Resources } from "../../resources.js";

export class StartedProcess extends EventEmitter {
  private stopper: (() => Promise<void>) | null = null;
  private pendingStop: PromiseWithResolvers<void> | null = null;
  private readonly stops: Promise<void>[] = [];
  private readonly sources: Map<PassThrough, Readable> = new Map();
  private readonly finishing: Set<PassThrough> = new Set();
  private processId: number | undefined = undefined;
  private code: number | null = null;
  private signal: NodeJS.Signals | null = null;
  private holdsOutput: boolean = false;
  private wasKilled: boolean = false;
  private ended: boolean = false;

  public readonly stdin: PassThrough = new PassThrough();
  public readonly stdout: PassThrough = new PassThrough();
  public readonly stderr: PassThrough = new PassThrough();

  public constructor() {
    super();
    this.stdin.on(Resources.errorEvent, () => undefined);
  }

  public get pid(): number | undefined {
    return this.processId;
  }

  public get exitCode(): number | null {
    return this.code;
  }

  public get signalCode(): NodeJS.Signals | null {
    return this.signal;
  }

  public get killed(): boolean {
    return this.wasKilled;
  }

  public get isOutputHeld(): boolean {
    return this.holdsOutput;
  }

  public get hasExited(): boolean {
    return this.ended;
  }

  public attach(processId: number, input: Writable, output: Readable, errors: Readable, stop: () => Promise<void>): void {
    this.listen(output, errors);
    this.attachInput(processId, input, stop);
  }

  public listen(output: Readable, errors: Readable): void {
    this.forward(output, this.stdout);
    this.forward(errors, this.stderr);
  }

  public attachInput(processId: number, input: Writable, stop: () => Promise<void>): void {
    this.processId = processId;
    this.stopper = stop;
    input.on(Resources.errorEvent, (error: Error) => this.stdin.destroy(error));
    this.stdin.pipe(input);
    this.emit(Resources.spawnEvent);
    const pending = this.pendingStop;
    this.pendingStop = null;
    if (!Object.isNull(pending))
      this.stopAsync().then(pending.resolve, pending.reject);
  }

  public fail(error: Error): void {
    const pending = this.pendingStop;
    this.pendingStop = null;
    pending?.resolve();
    this.emit(Resources.errorEvent, error);
  }

  public end(code: number | null, signal: NodeJS.Signals | null): void {
    this.ended = true;
    this.code = code;
    this.signal = signal;
    this.stdin.destroy();
    if (Object.isNull(this.stopper)) {
      this.stdout.end();
      this.stderr.end();
    }
    this.emit(Resources.exitEvent, code, signal);
    void Promise.allSettled([...this.stops, ...[this.stdout, this.stderr].map(t => this.drainAsync(t))])
      .then(() => this.emit(Resources.closeEvent, code, signal));
  }

  public kill(_signal?: NodeJS.Signals): boolean {
    this.wasKilled = true;
    this.stopAsync().catch(() => undefined);
    return true;
  }

  public stopAsync(): Promise<void> {
    if (this.hasExited)
      return Promise.resolve();
    if (!Object.isNull(this.stopper)) {
      const stop = this.stopper();
      this.stops.push(stop);
      return stop;
    }

    this.pendingStop ??= Promise.withResolvers<void>();
    return this.pendingStop.promise;
  }

  private forward(source: Readable, stream: PassThrough): void {
    this.sources.set(stream, source);
    source.on(Resources.dataEvent, (chunk: Buffer) => {
      if (stream.writable)
        stream.write(chunk);
    });
    source.once(Resources.endEvent, () => stream.end());
    ProgramOutput.pace(source, () => this.takesMoreAsync(stream));
  }

  private takesMoreAsync(stream: PassThrough): Promise<void> {
    return stream.writableNeedDrain && !this.finishing.has(stream) ? new Promise(resolve => stream.once(Resources.drainEvent, resolve)) : Promise.resolve();
  }

  private async drainAsync(stream: PassThrough): Promise<void> {
    if (stream.readableEnded || stream.readableFlowing !== true)
      return;

    const ended = once(stream, Resources.endEvent);
    const source = this.sources.get(stream);
    if (!Object.isUndefined(source) && !source.readableEnded)
      await this.finishAsync(source, stream);
    await ended;
  }

  private async finishAsync(source: Readable, stream: PassThrough): Promise<void> {
    this.finishing.add(stream);
    await ProgramOutput.readRestAsync(source);
    this.holdsOutput ||= !source.readableEnded && !source.destroyed;
    stream.end();
  }
}
