/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgComponentOutlet } from "@angular/common";
import { ChangeDetectorRef, Component, inject, input, type InputSignal, type Type } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

@Component({
  selector: "nol-test-tab",
  imports: [NgComponentOutlet],
  template: `<ng-container *ngComponentOutlet="page()" />`,
  styles: ":host { display: block; }"
})
export class TabHost {
  private readonly changes: ChangeDetectorRef = inject(ChangeDetectorRef);

  public readonly page: InputSignal<Type<unknown>> = input.required<Type<unknown>>();

  public static open(page: Type<unknown>): ComponentFixture<TabHost> {
    const fixture = TestBed.createComponent(TabHost);
    fixture.componentRef.setInput("page", page);
    fixture.autoDetectChanges();
    return fixture;
  }

  public conceal(): void {
    this.changes.detach();
  }

  public reveal(): void {
    this.changes.reattach();
    this.changes.markForCheck();
  }
}
