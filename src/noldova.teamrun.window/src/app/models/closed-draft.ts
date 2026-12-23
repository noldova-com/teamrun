/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IComposerDraft } from "../interfaces/i-composer-draft";
import { ComposerDraft } from "./composer-draft";

export class ClosedDraft implements IComposerDraft {
  public readonly ready: Promise<void> = Promise.resolve();
  public readonly isReading: boolean = true;

  public edit(): void {
    return;
  }

  public take(): ComposerDraft {
    return new ComposerDraft(String.empty, String.empty, []);
  }

  public takeMissing(): null {
    return null;
  }

  public startSending(): void {
    return;
  }

  public endSending(): void {
    return;
  }

  public flush(): Promise<boolean> {
    return Promise.resolve(true);
  }

  public release(): void {
    return;
  }
}
