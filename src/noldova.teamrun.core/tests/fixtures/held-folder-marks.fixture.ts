/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FolderMarks, type IFolderIdentity } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

import { SampleFolderIdentity } from "./sample-folder-identity.fixture.js";
import { SystemCallError } from "./system-call-error.fixture.js";

export class HeldFolderMarks {
  private static readonly IDENTITY: IFolderIdentity = new SampleFolderIdentity(7n, 9n);

  public readonly timer: ManualTimer = new ManualTimer();
  public readonly marks: FolderMarks = new FolderMarks(() => this.statAsync(), this.timer);
  private asked: PromiseWithResolvers<void> = Promise.withResolvers();
  private held: PromiseWithResolvers<IFolderIdentity> | null = null;

  public hold(): void {
    this.asked = Promise.withResolvers();
    this.held = Promise.withResolvers();
  }

  public untilAskedAsync(): Promise<void> {
    return this.asked.promise;
  }

  public async untilReadAsync(): Promise<void> {
    await new Promise<void>(resolve => setImmediate(resolve));
  }

  public release(isThere: boolean = true): void {
    if (isThere)
      this.held?.resolve(HeldFolderMarks.IDENTITY);
    else
      this.held?.reject(new SystemCallError("Gone.", "ENOENT", "lstat"));
    this.held = null;
  }

  private statAsync(): Promise<IFolderIdentity> {
    this.asked.resolve();
    return Object.isNull(this.held) ? Promise.resolve(HeldFolderMarks.IDENTITY) : this.held.promise;
  }
}
