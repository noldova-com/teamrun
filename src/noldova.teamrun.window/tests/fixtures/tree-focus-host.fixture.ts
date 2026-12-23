/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ElementRef, Injector, type Signal, type WritableSignal, computed, inject, signal, viewChildren } from "@angular/core";

import { TreeItemDirective } from "../../src/app/components/projects-view/tree-item.directive";
import { TreeFocus } from "../../src/app/models/tree-focus";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";

@Component({
  selector: "nol-test-tree",
  imports: [TreeItemDirective],
  template: `
    @for (key of keys(); track key) {
      <div [nolTeamrunTreeItem]="tree" [treeKey]="key" [treeLabel]="key" [treeParent]="parents.get(key) ?? null" [treeExpanded]="true"
        (renamed)="renamed.push(key)" (kept)="kept.push(key)">{{ key }}</div>
    }
    @for (key of otherKeys; track key) {
      <div [nolTeamrunTreeItem]="other" [treeKey]="key" [treeLabel]="key">{{ key }}</div>
    }
    <button class="outside">Outside</button>
  `
})
export class TreeFocusHost {
  public readonly keys: WritableSignal<readonly string[]> = signal(["a", "a1", "a2", "b"]);
  public readonly parents: ReadonlyMap<string, string> = new Map([["a1", "a"], ["a2", "a"]]);
  public readonly preferred: WritableSignal<string | null> = signal(null);
  public readonly renamed: string[] = [];
  public readonly kept: string[] = [];
  public readonly items: Signal<readonly TreeItemDirective[]> = viewChildren(TreeItemDirective);
  public readonly reversed: WritableSignal<boolean> = signal(false);
  public readonly tree: TreeFocus = new TreeFocus(computed(() => this.reversed() ? this.items().toReversed() : this.items()), this.preferred, inject(Injector));
  public readonly otherKeys: readonly string[] = ["x", "y"];
  public readonly other: TreeFocus = new TreeFocus(this.items, signal(null), inject(Injector));
  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  public get tabStops(): string[] {
    return this.items().filter(t => t.owner() === this.tree && t.element.tabIndex === 0).map(t => t.treeKey());
  }

  public get outside(): HTMLButtonElement {
    return PartReads.buttonOf(this.element.querySelector(".outside"));
  }

  public static get focused(): string | null {
    return document.activeElement?.textContent?.trim() ?? null;
  }

  public item(key: string): TreeItemDirective {
    return Required.of(this.items().find(t => t.treeKey() === key));
  }
}
