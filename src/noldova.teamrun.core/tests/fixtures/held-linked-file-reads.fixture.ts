/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { LinkedFile } from "@noldova/teamrun.protocol";

export class HeldLinkedFileReads {
  public readonly paths: string[] = [];
  private readonly held: Map<string, PromiseWithResolvers<LinkedFile | null>> = new Map();

  public readAsync(path: string): Promise<LinkedFile | null> {
    this.paths.push(path);
    const held = Promise.withResolvers<LinkedFile | null>();
    this.held.set(path, held);
    return held.promise;
  }

  public release(path: string, file: LinkedFile | null): void {
    this.held.get(path)?.resolve(file);
    this.held.delete(path);
  }

  public fail(path: string): void {
    this.held.get(path)?.reject(new Error(`No read of ${path}.`));
    this.held.delete(path);
  }
}
