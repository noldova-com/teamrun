/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { By } from "@angular/platform-browser";
import { MessageComponent } from "@noldova/ui.components.angular";

import { HistoryMessageComponent } from "../../src/app/components/history-message/history-message.component";
import { HistoryView } from "./history-view.fixture";
import { OpeningFrame } from "./opening-frame.fixture";

export class OpeningFrames {
  private static readonly paragraphs: string = ".nol-markdown-paragraph";
  private readonly view: HistoryView;
  private readonly messageId: string;

  public constructor(view: HistoryView, messageId: string) {
    this.view = view;
    this.messageId = messageId;
  }

  public async recordAsync(open: () => Promise<void>): Promise<readonly OpeningFrame[]> {
    const frames: OpeningFrame[] = [];
    let isOpen = false;
    const opened = open().finally(() => isOpen = true);
    while (!isOpen) {
      await HistoryView.renderedFrameAsync();
      frames.push(...this.frame());
    }
    await opened;
    return frames;
  }

  public beginsAtEnd(): boolean {
    return this.view.fixture().debugElement.queryAll(By.directive(HistoryMessageComponent))
      .filter(t => t.injector.get(HistoryMessageComponent).message().id === this.messageId)
      .some(t => t.query(By.directive(MessageComponent)).injector.get(MessageComponent).fromEnd());
  }

  public frame(): readonly OpeningFrame[] {
    const shown = [...this.view.element().querySelectorAll(`[data-message-id="${this.messageId}"] ${OpeningFrames.paragraphs}`)];
    const last = shown.at(-1);
    const viewport = this.view.viewport();
    return Object.isUndefined(last) || Object.isNull(viewport) ? []
      : [new OpeningFrame(shown.length, last.getBoundingClientRect().bottom - viewport.getBoundingClientRect().bottom)];
  }
}
