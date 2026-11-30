/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, Injector, type Signal, inject, signal, viewChildren } from "@angular/core";

import { TreeItemDirective } from "../../src/app/components/projects-view/tree-item.directive";
import { TreeFocus } from "../../src/app/models/tree-focus";
import { Required } from "./required.fixture";

@Component({
  selector: "nol-test-tree-item",
  imports: [TreeItemDirective],
  template: `
    @for (key of keys; track key) {
      <div [nolTeamrunTreeItem]="tree" [treeKey]="key" [treeLabel]="'Label ' + key" [treeParent]="parents.get(key) ?? null"
        [treeExpanded]="expanded.get(key) ?? null" [treeLevel]="levels.get(key) ?? null" (activated)="events.push('activated ' + key)"
        (toggled)="events.push('toggled ' + key)" (renamed)="events.push('renamed ' + key)">
        <span>{{ key }}</span>
        <button type="button" class="inner">Inner</button>
      </div>
    }
  `
})
export class TreeItemHost {
  public readonly keys: readonly string[] = ["a", "a1", "b", "deep"];
  public readonly parents: ReadonlyMap<string, string> = new Map([["a1", "a"]]);
  public readonly expanded: ReadonlyMap<string, boolean> = new Map([["a", true], ["b", false]]);
  public readonly levels: ReadonlyMap<string, number> = new Map([["deep", 3]]);
  public readonly events: string[] = [];
  public readonly items: Signal<readonly TreeItemDirective[]> = viewChildren(TreeItemDirective);
  public readonly tree: TreeFocus = new TreeFocus(this.items, signal(null), inject(Injector));

  public static get focused(): string | null {
    return document.activeElement?.querySelector("span")?.textContent?.trim() ?? null;
  }

  public item(key: string): TreeItemDirective {
    return Required.of(this.items().find(t => t.treeKey() === key));
  }

  public inner(key: string): HTMLElement {
    return Required.of(this.item(key).element.querySelector<HTMLElement>(".inner"));
  }
}
