/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApplicationRef, Injector } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import { FocusAfterDelete } from "../../../src/app/models/focus-after-delete";
import { PartReads } from "../../fixtures/part-reads.fixture";

describe("FocusAfterDelete", () => {
  let host: HTMLElement;
  let control: HTMLButtonElement;
  let target: HTMLButtonElement;
  let other: HTMLButtonElement;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    host = document.createElement("div");
    host.innerHTML = "<button>Delete</button><button>Next</button><button>Search</button>";
    document.body.append(host);
    control = PartReads.buttonOf(host.children.item(0));
    target = PartReads.buttonOf(host.children.item(1));
    other = PartReads.buttonOf(host.children.item(2));
    control.focus();
  });

  afterEach(() => host.remove());

  it("moves focus to the target once the deleted control has gone and left focus nowhere", async () => {
    FocusAfterDelete.later(TestBed.inject(Injector), control, () => target, () => null);
    control.remove();
    TestBed.inject(ApplicationRef).tick();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(document.activeElement).toBe(target);
  });

  it("moves focus to the fallback when there is no target, while the control still holds focus", async () => {
    FocusAfterDelete.later(TestBed.inject(Injector), control, () => null, () => other);
    TestBed.inject(ApplicationRef).tick();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(document.activeElement).toBe(other);
  });

  it("leaves focus where it went when something else took it", async () => {
    FocusAfterDelete.later(TestBed.inject(Injector), control, () => target, () => null);
    other.focus();
    TestBed.inject(ApplicationRef).tick();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(document.activeElement).toBe(other);
  });
});
