/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComposerDraft } from "../models/composer-draft";

export interface IComposerDraft {
  readonly ready: Promise<void>;
  readonly isReading: boolean;
  edit(draft: ComposerDraft): void;
  take(): ComposerDraft;
  takeMissing(): readonly string[] | null;
  startSending(): void;
  endSending(isSent: boolean): void;
  flush(): Promise<boolean>;
  release(): void;
}
