/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Message, MessageAuthor, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { SampleData } from "./sample-data.fixture";

export class ReplyHeader {
  private readonly root: ParentNode;

  public constructor(root: ParentNode) {
    this.root = root;
  }

  public static providerReply(kind: string, teammateId: string | null, teammateName: string | null): Message {
    return new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Cancelled, [],
      new Provenance(null, new RequestedSettings(kind, "gpt-5", "high"), new ObservedSettings(kind, null, null, null), null, false),
      SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], teammateId, teammateName);
  }

  public texts(): string[] {
    return [...this.find(".nol-message-header").children].filter(t => !t.matches(".nol-message-time, .nol-message-avatar")).map(t => t.textContent?.trim() ?? String.empty);
  }

  public text(): string | null {
    return this.find(".nol-message-header").textContent;
  }

  public height(): number {
    return this.box(".nol-message-header").height;
  }

  public expectChipGap(): void {
    const before = [...this.root.querySelectorAll(".nol-message-time, .nol-message-copy, .stats-button")].map(t => t.getBoundingClientRect().right);
    AppearanceFixture.expectPixels(this.box(".nol-message-header .nol-chip").left - Math.max(...before), AppearanceFixture.measureLook("space-2"));
  }

  private box(selector: string): DOMRect {
    return this.find(selector).getBoundingClientRect();
  }

  private find(selector: string): Element {
    const found: Element | null = this.root.querySelector(selector);
    if (Object.isNull(found))
      throw new Error(`The reply shows no ${selector}.`);
    return found;
  }
}
