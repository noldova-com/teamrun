/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EventEmitter, once } from "node:events";
import { Socket } from "node:net";
import { PassThrough, type Readable, type Writable } from "node:stream";
import { StringDecoder } from "node:string_decoder";

import "@noldova/context.core";
import { type LeftWork, ProgramOutput } from "@noldova/teamrun.core";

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
  private endTime: number | null = null;
  private readonly leaving: PromiseWithResolvers<LeftWork | null> = Promise.withResolvers();
  private lateText: string = String.empty;
  private lateReader: ((text: string) => void) | null = null;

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

  public get endedAt(): number | null {
    return this.endTime;
  }

  public get hasExited(): boolean {
    return !Object.isNull(this.endTime);
  }

  public get left(): Promise<LeftWork | null> {
    return this.leaving.promise;
  }

  public onLateOutput(read: (text: string) => void): void {
    this.lateReader = read;
    if (this.lateText.length > 0)
      read(this.lateText);
    this.lateText = String.empty;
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
    this.leaving.resolve(null);
    this.emit(Resources.errorEvent, error);
  }

  public end(code: number | null, signal: NodeJS.Signals | null, left: Promise<LeftWork | null> = Promise.resolve(null)): void {
    this.leaving.resolve(left);
    this.endTime = Date.now();
    this.code = code;
    this.signal = signal;
    this.stdin.destroy();
    void this.closeAsync();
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
    const late = new StringDecoder(Resources.utf8Encoding);
    this.sources.set(stream, source);
    source.on(Resources.dataEvent, (chunk: Buffer) => {
      if (stream.writable)
        stream.write(chunk);
      else
        this.readLate(late.write(chunk));
    });
    source.once(Resources.endEvent, () => stream.end());
    ProgramOutput.pace(source, () => this.takesMoreAsync(stream));
  }

  private readLate(text: string): void {
    if (Object.isNull(this.lateReader))
      this.lateText = `${this.lateText}${text}`.slice(-Resources.lateOutputLimit);
    else
      this.lateReader(text);
  }

  private takesMoreAsync(stream: PassThrough): Promise<void> {
    return stream.writableNeedDrain && !this.finishing.has(stream) ? new Promise(resolve => stream.once(Resources.drainEvent, resolve)) : Promise.resolve();
  }

  private async closeAsync(): Promise<void> {
    const outputs = [this.stdout, this.stderr];
    const taken = Promise.allSettled(outputs.filter(t => StartedProcess.isRead(t)).map(t => once(t, Resources.closeEvent)));
    await Promise.all(outputs.map(t => this.finishAsync(t)));
    await Promise.allSettled(outputs.filter(t => StartedProcess.isRead(t))
      .map(t => Promise.race([once(t, Resources.closeEvent), once(t, Resources.pauseEvent)])));
    this.emit(Resources.exitEvent, this.code, this.signal);
    await Promise.allSettled([...this.stops, taken]);
    this.emit(Resources.closeEvent, this.code, this.signal);
  }

  private async finishAsync(stream: PassThrough): Promise<void> {
    const source = this.sources.get(stream);
    if (!Object.isUndefined(source) && !source.readableEnded) {
      this.finishing.add(stream);
      await ProgramOutput.readRestAsync(source);
      const isHeld = !source.readableEnded && !source.destroyed;
      this.holdsOutput ||= isHeld;
      if (isHeld && source instanceof Socket)
        source.unref();
    }
    stream.end();
  }

  private static isRead(stream: PassThrough): boolean {
    return stream.readable && stream.readableFlowing === true;
  }
}
