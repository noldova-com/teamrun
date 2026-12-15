/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ComposerDraft } from "../../src/app/models/composer-draft";
import type { ComposerDraftService } from "../../src/app/services/composer-draft.service";
import { Required } from "./required.fixture";

export class EditWatch {
  private readonly drafts: ComposerDraftService;
  private readonly answers: Map<string, (saved: boolean) => void> = new Map();

  public constructor(drafts: ComposerDraftService) {
    this.drafts = drafts;
  }

  public start(chatId: string, isLeft: boolean): void {
    this.drafts.watchEdit(new ComposerDraft(chatId, "changed", []), new Promise<boolean>(resolve => this.answers.set(chatId, resolve)), () => isLeft);
  }

  public answer(chatId: string, saved: boolean): void {
    Required.of(this.answers.get(chatId))(saved);
  }
}
