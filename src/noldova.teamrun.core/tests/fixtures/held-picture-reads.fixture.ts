/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { PictureFile, type PictureRead } from "@noldova/teamrun.core";

import { ChangeSignal } from "./change-signal.fixture.js";

export class HeldPictureReads {
  public readonly paths: string[] = [];
  private readonly failures: Map<string, Error> = new Map();
  private readonly held: Map<string, PromiseWithResolvers<PictureRead>> = new Map();

  public readAsync(path: string, within: string): Promise<PictureRead> {
    this.paths.push(path);
    ChangeSignal.notify();
    const failure = this.failures.get(path);
    this.failures.delete(path);
    if (!Object.isUndefined(failure))
      return Promise.reject(failure);
    return this.held.get(path)?.promise ?? PictureFile.readAsync(path, within);
  }

  public failNext(path: string, error: Error): void {
    this.failures.set(path, error);
  }

  public hold(...paths: readonly string[]): void {
    for (const path of paths)
      this.held.set(path, Promise.withResolvers<PictureRead>());
  }

  public release(path: string, read: PictureRead): void {
    this.held.get(path)?.resolve(read);
    this.held.delete(path);
  }

  public fail(path: string, error: Error): void {
    this.held.get(path)?.reject(error);
    this.held.delete(path);
  }
}
