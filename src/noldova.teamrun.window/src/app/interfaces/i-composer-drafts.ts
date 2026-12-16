/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IComposerDraft } from "./i-composer-draft";
import type { IDraftView } from "./i-draft-view";

export interface IComposerDrafts {
  open(conversationId: string, view: IDraftView): IComposerDraft;
}
