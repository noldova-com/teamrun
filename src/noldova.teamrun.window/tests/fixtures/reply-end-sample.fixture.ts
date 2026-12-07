/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ReplyEndSample {
  public readonly gap: number;
  public readonly top: number;
  public readonly height: number;
  public readonly viewHeight: number;
  public readonly scrollTop: number;
  public readonly scrollHeight: number;
  public readonly moment: string;

  public constructor(view: HTMLElement, row: HTMLElement, moment: string) {
    const box = row.getBoundingClientRect();
    this.gap = view.scrollHeight - view.scrollTop - view.clientHeight;
    this.top = box.top - view.getBoundingClientRect().top;
    this.height = box.height;
    this.viewHeight = view.clientHeight;
    this.scrollTop = view.scrollTop;
    this.scrollHeight = view.scrollHeight;
    this.moment = moment;
  }

  public scrolls(): string {
    return `scroll top and height ${this.scrollTop} and ${this.scrollHeight}`;
  }

  public heights(): string {
    return `${this.height} and ${this.viewHeight}`;
  }
}
