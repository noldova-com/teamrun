/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OrganizationChatOpening } from "./organization-chat-opening.js";

export class ManagerChat {
  public readonly opening: OrganizationChatOpening;
  public readonly teammateId: string;

  public constructor(opening: OrganizationChatOpening, teammateId: string) {
    this.opening = opening;
    this.teammateId = teammateId;
  }
}
