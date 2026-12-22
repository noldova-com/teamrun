/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComponentFixture } from "@angular/core/testing";

import { Required } from "./required.fixture";

export class ConcealedTab {
  private static readonly concealed: string = "nol-tab-content-concealed";

  public static motionsOf<T>(fixture: ComponentFixture<T>, element: () => Element): readonly number[] {
    const tab = Required.of((fixture.nativeElement as HTMLElement).parentElement);
    const count = (): number => element().getAnimations().length;
    const before = count();
    let hidden: number;
    fixture.componentRef.changeDetectorRef.detach();
    tab.classList.add(ConcealedTab.concealed);
    try {
      hidden = count();
    }
    finally {
      tab.classList.remove(ConcealedTab.concealed);
      fixture.componentRef.changeDetectorRef.reattach();
    }
    return [before, hidden, count()];
  }
}
