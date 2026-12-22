/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import type { ILog } from "../../interfaces/i-log.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { AttachmentStore } from "../engine/attachment-store.js";

export class AttachmentRemovals {
  private readonly context: DatabaseContext;
  private readonly attachments: AttachmentStore;
  private readonly log: ILog | null;

  public constructor(context: DatabaseContext, attachments: AttachmentStore, log: ILog | null) {
    this.context = context;
    this.attachments = attachments;
    this.log = log;
  }

  public async finishAsync(names: readonly string[], describe: (error: unknown) => string): Promise<void> {
    const failures: unknown[] = [];
    const removed = names.filter(t => this.tryRemove(t, failures));
    try {
      await this.context.owedRemovals.settleAsync(OwedRemovalKind.Attachment, removed);
    }
    catch (error) {
      failures.push(error);
    }
    if (failures.length > 0)
      this.log?.write(describe(failures[0]));
  }

  public async finishOwedAsync(): Promise<void> {
    const describe = (error: unknown): string => Resources.formatOwedFilesNotRemoved(Resources.formatFailureReason(error));
    try {
      await this.finishAsync((await this.context.owedRemovals.listAsync(OwedRemovalKind.Attachment)).map(t => t.name), describe);
    }
    catch (error) {
      this.log?.write(describe(error));
    }
  }

  private tryRemove(name: string, failures: unknown[]): boolean {
    try {
      return this.attachments.remove(name);
    }
    catch (error) {
      failures.push(error);
      return false;
    }
  }
}
