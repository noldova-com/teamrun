/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWindowPartContext } from "@noldova/desktop.window";

import { NotPutBackStoreService } from "./not-put-back-store.service";
import { OrganizationCatalog } from "./organization-catalog";
import { PersonFlagStoreService } from "./person-flag-store.service";

export class FirstLines {
  public static async startedAsync(context: IWindowPartContext): Promise<void> {
    await Promise.allSettled([PersonFlagStoreService, NotPutBackStoreService, OrganizationCatalog].map(t => t.startedAsync(context)));
  }
}
