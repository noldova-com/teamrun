/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { KeptDraft } from "../models/kept-draft";

export interface IKeptDrafts {
  keep(draft: KeptDraft): void;
  startSending(draft: KeptDraft): void;
  endSending(draft: KeptDraft, isSent: boolean): void;
  release(draft: KeptDraft): void;
}
