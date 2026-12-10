/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal } from "@angular/core";

import "@noldova/context.core";
import { GitLinkReferences } from "@noldova/git.window";
import type { ILinkReferenceSource } from "@noldova/ui.components.angular";

export class ChatLinkReferences {
  public static of(folder: Signal<string | null>): Signal<ILinkReferenceSource | null> {
    return computed(() => ChatLinkReferences.inFolder(folder()));
  }

  private static inFolder(folder: string | null): ILinkReferenceSource | null {
    return Object.isNull(folder) ? null : GitLinkReferences.of(folder);
  }
}
