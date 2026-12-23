/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChildProcess } from "node:child_process";
import { subscribe, unsubscribe } from "node:diagnostics_channel";

import "@noldova/context.core";

export class PackageTestPrograms {
  private static readonly CHANNEL: string = "child_process";

  private readonly describeMoment: () => string;
  private readonly moments: Map<ChildProcess, string> = new Map<ChildProcess, string>();
  private readonly onStarted: (message: unknown) => void;

  public constructor(describeMoment: () => string) {
    this.describeMoment = describeMoment;
    this.onStarted = t => this.add(t);
  }

  private static isOpen(program: ChildProcess): boolean {
    return Object.isString(program.spawnfile) && !Object.isUndefined(program.pid)
      && (PackageTestPrograms.isRunning(program) || PackageTestPrograms.hasOpenPipe(program));
  }

  private static hasOpenPipe(program: ChildProcess): boolean {
    return program.stdio.some(t => !Object.isNull(t) && !Object.isUndefined(t) && !t.destroyed);
  }

  private static keepsProcess(program: ChildProcess): boolean {
    return PackageTestPrograms.isRunning(program) && PackageTestPrograms.hasReferencedHandle(program)
      || program.stdio.some(t => !Object.isNull(t) && !Object.isUndefined(t) && "readable" in t && t.readable && PackageTestPrograms.hasReferencedHandle(t));
  }

  private static hasReferencedHandle(resource: object): boolean {
    if (!("_handle" in resource) || !Object.isObject(resource._handle) || !("hasRef" in resource._handle))
      return false;
    const handle = resource._handle;
    return Object.isFunction(handle.hasRef) && handle.hasRef() === true;
  }

  private static isRunning(program: ChildProcess): boolean {
    return Object.isNull(program.exitCode) && Object.isNull(program.signalCode);
  }

  public start(): void {
    subscribe(PackageTestPrograms.CHANNEL, this.onStarted);
  }

  public stop(): void {
    unsubscribe(PackageTestPrograms.CHANNEL, this.onStarted);
  }

  public listOpen(): string[] {
    this.forgetClosed();
    return [...this.moments].filter(([t]) => PackageTestPrograms.keepsProcess(t)).map(([program, moment]) => {
      const state = PackageTestPrograms.isRunning(program) ? "still running" : "ended, but a pipe to it is open";
      return `${program.spawnfile} (process ${program.pid}, ${state}), started ${moment}`;
    });
  }

  private add(message: unknown): void {
    if (!Object.isObject(message) || !("process" in message) || !(message.process instanceof ChildProcess))
      return;
    this.forgetClosed();
    this.moments.set(message.process, this.describeMoment());
  }

  private forgetClosed(): void {
    for (const program of this.moments.keys())
      if (!PackageTestPrograms.isOpen(program))
        this.moments.delete(program);
  }
}
