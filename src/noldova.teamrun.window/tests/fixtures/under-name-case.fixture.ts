/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class UnderNameCase {
  public readonly note: string;
  public readonly label: string;
  public readonly text: string;
  public readonly live: boolean;
  public readonly tags: readonly string[];
  public readonly setup: () => Promise<void>;

  public constructor(note: string, label: string, text: string, live: boolean, tags: readonly string[], setup: () => Promise<void>) {
    this.note = note;
    this.label = label;
    this.text = text;
    this.live = live;
    this.tags = tags;
    this.setup = setup;
  }
}
