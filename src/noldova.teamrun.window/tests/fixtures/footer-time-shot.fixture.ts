/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComponentFixture } from "@angular/core/testing";

import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import type { ConversationComponent } from "../../src/app/components/conversation/conversation.component";

export class FooterTimeShot {
  public static readonly start: number = Date.parse(SampleData.timestamp);

  private readonly fixture: ComponentFixture<ConversationComponent>;
  private readonly reply: string;

  public constructor(fixture: ComponentFixture<ConversationComponent>, reply: string) {
    this.fixture = fixture;
    this.reply = reply;
  }

  public static at(seconds: number): string {
    return new Date(FooterTimeShot.start + seconds * 1000).toISOString();
  }

  public get element(): HTMLElement {
    return this.fixture.nativeElement;
  }

  public rows(): readonly HTMLElement[] {
    return [...this.element.querySelectorAll<HTMLElement>("nol-teamrun-history-message")];
  }

  public row(): HTMLElement {
    return Required.of(this.rows().find(t => t.getAttribute("data-message-id") === this.reply));
  }

  public copy(): HTMLElement {
    return Required.of(this.row().querySelector<HTMLElement>(".nol-message-copy"));
  }

  public time(): HTMLElement {
    return Required.of(this.row().querySelector<HTMLElement>(".nol-message-gutter > .nol-message-time"));
  }
}
