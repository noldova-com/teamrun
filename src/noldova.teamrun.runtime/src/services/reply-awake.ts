/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleSettings, WorkItem } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import type { IEventListener } from "@noldova/teamrun.core";

import type { IAwakeContext } from "../interfaces/i-awake-context.js";
import type { IReplyRuns } from "../interfaces/i-reply-runs.js";
import { Resources } from "../resources.js";

export class ReplyAwake implements IEventListener, Disposable {
  private readonly context: IAwakeContext;
  private readonly settings: IModuleSettings;
  private readonly engine: IReplyRuns;
  private item: WorkItem | null = null;
  private isDisposed: boolean = false;

  public constructor(context: IAwakeContext, settings: IModuleSettings, engine: IReplyRuns) {
    this.context = context;
    this.settings = settings;
    this.engine = engine;
    settings.onChanged(Resources.preventSleepSetting, () => this.onEvent());
  }

  private get isOn(): boolean {
    return this.settings.read(Resources.preventSleepSetting) !== false;
  }

  public onEvent(): void {
    if (this.isDisposed || this.engine.activeRunCount === 0 || !this.isOn)
      this.release();
    else if (Object.isNull(this.item)) {
      const item = this.context.keepAwake(Resources.replyAwake);
      this.item = item;
      void this.releaseWhenIdle(item);
    }
  }

  public [Symbol.dispose](): void {
    this.isDisposed = true;
    this.release();
  }

  private release(): void {
    const item = this.item;
    this.item = null;
    if (!Object.isNull(item))
      item[Symbol.dispose]();
  }

  private async releaseWhenIdle(item: WorkItem): Promise<void> {
    while (this.item === item && this.engine.activeRunCount > 0)
      await this.engine.waitForIdle().catch(() => undefined);
    if (this.item === item)
      this.release();
  }
}
