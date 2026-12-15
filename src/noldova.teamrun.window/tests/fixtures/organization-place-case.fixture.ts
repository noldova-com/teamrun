/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OrganizationPlaceCase {
  public readonly shown: string;
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly names: readonly string[];
  public readonly teammateIds: readonly string[];
  public readonly label: string;

  public constructor(shown: string, chatId: string, teammateId: string | null, names: readonly string[], teammateIds: readonly string[],
    label: string) {
    this.shown = shown;
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.names = names;
    this.teammateIds = teammateIds;
    this.label = label;
  }
}
