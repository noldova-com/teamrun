/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";

import { CheckpointNoteComponent } from "../../src/app/components/checkpoint-note/checkpoint-note.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";

export class CheckpointNotePart {
  public static readonly setting: string = "checkpoints.followIgnoreFiles";
  public readonly context: FakeWindowPartContext;
  public readonly fixture: ComponentFixture<CheckpointNoteComponent>;
  private dismissed: number = 0;

  private constructor(context: FakeWindowPartContext) {
    this.context = context;
    this.fixture = TestBed.createComponent(CheckpointNoteComponent);
    this.fixture.componentInstance.dismissed.subscribe(() => this.dismissed++);
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get dismissals(): number {
    return this.dismissed;
  }

  public static async createAsync(followsIgnoreFiles: boolean | null, prepare: (context: FakeWindowPartContext) => void = () => undefined): Promise<CheckpointNotePart> {
    const context = SampleData.createContext();
    if (!Object.isNull(followsIgnoreFiles))
      context.changeSetting(CheckpointNotePart.setting, followsIgnoreFiles);
    prepare(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    const part = new CheckpointNotePart(context);
    await part.fixture.whenStable();
    return part;
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public has(selector: string): boolean {
    return !Object.isNull(this.root.querySelector(selector));
  }

  public box(selector: string): DOMRect {
    return this.one(selector).getBoundingClientRect();
  }

  public boxes(selector: string): readonly DOMRect[] {
    return Array.from(this.root.querySelectorAll(selector), t => t.getBoundingClientRect());
  }

  public texts(selector: string): readonly string[] {
    return PartReads.texts(this.root, selector);
  }

  public async clickAsync(selector: string): Promise<void> {
    this.one(selector).click();
    await this.fixture.whenStable();
  }
}
