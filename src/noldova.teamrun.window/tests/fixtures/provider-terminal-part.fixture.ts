/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";

import { ProviderTerminalComponent } from "../../src/app/components/provider-terminal/provider-terminal.component";
import { FakeEmbeddedTerminals } from "./fake-embedded-terminals.fixture";
import { PartReads } from "./part-reads.fixture";

export class ProviderTerminalPart {
  public readonly terminals: FakeEmbeddedTerminals;
  public readonly fixture: ComponentFixture<ProviderTerminalComponent>;
  public closed: number = 0;

  private constructor(terminals: FakeEmbeddedTerminals) {
    this.terminals = terminals;
    TestBed.configureTestingModule({ providers: [{ provide: ProviderTerminalComponent.opener, useValue: terminals }] });
    this.fixture = TestBed.createComponent(ProviderTerminalComponent);
    this.fixture.componentRef.setInput("sessionId", "session-1");
    this.fixture.componentRef.setInput("title", "Desk");
    this.fixture.componentInstance.closed.subscribe(() => this.closed++);
    this.root.style.inlineSize = "20rem";
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public static async createAsync(refusal: Error | null = null): Promise<ProviderTerminalPart> {
    const terminals = new FakeEmbeddedTerminals();
    if (!Object.isNull(refusal))
      terminals.refuse(refusal);
    return await ProviderTerminalPart.createWithAsync(terminals);
  }

  public static async createWithAsync(terminals: FakeEmbeddedTerminals): Promise<ProviderTerminalPart> {
    const part = new ProviderTerminalPart(terminals);
    await part.fixture.whenStable();
    return part;
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public box(selector: string): DOMRect {
    return this.one(selector).getBoundingClientRect();
  }
}
