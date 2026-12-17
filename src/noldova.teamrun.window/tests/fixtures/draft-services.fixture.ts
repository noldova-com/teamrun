/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { WindowPartTokens } from "@noldova/desktop.window";

import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { ComposerDraftService } from "../../src/app/services/composer-draft.service";
import { Resources } from "../../src/resources";
import type { FakeClock } from "./fake-clock.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";

export class DraftServices {
  private readonly context: FakeWindowPartContext;
  private readonly store: ChatStoreService;
  private readonly clock: FakeClock;

  public constructor(context: FakeWindowPartContext, store: ChatStoreService, clock: FakeClock) {
    this.context = context;
    this.store = store;
    this.clock = clock;
  }

  public provide(interval: number = Resources.draftSaveInterval): ComposerDraftService {
    TestBed.configureTestingModule({ providers: [ComposerDraftService.provider, { provide: WindowPartTokens.context, useValue: this.context },
      { provide: ChatStoreService, useValue: this.store }, { provide: ClockService, useValue: this.clock }, { provide: ComposerDraftService.interval, useValue: interval }] });
    return TestBed.inject(ComposerDraftService);
  }

  public static refusal(...reasons: readonly string[]): string {
    return Resources.formatDraftsNotSaved([Resources.untitledConversation], reasons);
  }
}
