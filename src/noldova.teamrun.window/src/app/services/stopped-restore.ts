/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type UnusedCheckpoints, UnusedCheckpointsFinishOutcome, type UnusedCheckpointsFinishResult } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ConfirmRequest } from "../models/confirm-request";
import { ConversationActions } from "./conversation-actions";

export class StoppedRestore {
  private readonly folder: string;
  private readonly size: string;

  public constructor({ path, size }: UnusedCheckpoints) {
    this.folder = Resources.formatUnusedFolder(Object.isNull(path) ? null : ConversationActions.folderNameOf(path));
    this.size = Resources.formatFileSize(size);
  }

  public get finishQuestion(): ConfirmRequest {
    return new ConfirmRequest(Resources.unusedFinishTitle, Resources.formatUnusedFinishText(this.folder), Resources.unusedFinishConfirmLabel);
  }

  public static doneOf({ outcome, notPutBack }: UnusedCheckpointsFinishResult): string | null {
    if (outcome !== UnusedCheckpointsFinishOutcome.Finished && outcome !== UnusedCheckpointsFinishOutcome.Undone)
      return null;
    return Resources.formatUnusedFinished(outcome === UnusedCheckpointsFinishOutcome.Finished, Resources.formatNotPutBack(notPutBack));
  }

  public failureOf({ outcome, paths }: UnusedCheckpointsFinishResult): ConfirmRequest | null {
    switch (outcome) {
      case UnusedCheckpointsFinishOutcome.Blocked:
        return StoppedRestore.failure(Resources.formatUnusedFinishBlocked(this.folder, paths));
      case UnusedCheckpointsFinishOutcome.OwnFolderLeft:
        return StoppedRestore.failure(Resources.formatUnusedFinishStuck(this.folder, paths.join(Resources.unusedNamesSeparator)));
      case UnusedCheckpointsFinishOutcome.FolderMissing:
        return StoppedRestore.failure(Resources.formatUnusedFinishGone(this.folder));
      case UnusedCheckpointsFinishOutcome.OtherFolder:
        return StoppedRestore.failure(Resources.formatUnusedFinishOther(this.folder));
      case UnusedCheckpointsFinishOutcome.Unreadable:
        return StoppedRestore.failure(Resources.formatUnusedFinishUnreadable(this.folder), null);
      default:
        return null;
    }
  }

  public failureOfError(error: string): ConfirmRequest {
    return StoppedRestore.failure(error);
  }

  public deleteQuestionOf({ outcome, paths }: UnusedCheckpointsFinishResult): ConfirmRequest {
    const text = `${this.leftOf(outcome, paths)} ${Resources.formatUnusedGiveUpLoss(this.size)}`;
    return new ConfirmRequest(Resources.unusedGiveUpTitle, text, Resources.deleteLabel, null, true);
  }

  private leftOf(outcome: UnusedCheckpointsFinishOutcome, paths: readonly string[]): string {
    switch (outcome) {
      case UnusedCheckpointsFinishOutcome.FolderMissing:
      case UnusedCheckpointsFinishOutcome.OtherFolder:
        return Resources.formatUnusedGiveUpGone(this.folder);
      case UnusedCheckpointsFinishOutcome.OwnFolderLeft:
        return Resources.formatUnusedGiveUpStuck(this.folder, paths.join(Resources.unusedNamesSeparator));
      case UnusedCheckpointsFinishOutcome.Unreadable:
        return Resources.formatUnusedGiveUpUnreadable(this.folder);
      default:
        return Resources.formatUnusedGiveUpText(this.folder);
    }
  }

  private static failure(text: string, confirmLabel: string | null = Resources.tryAgainLabel): ConfirmRequest {
    return new ConfirmRequest(Resources.unusedFinishFailedTitle, text, confirmLabel, Resources.unusedGiveUpLabel);
  }
}
