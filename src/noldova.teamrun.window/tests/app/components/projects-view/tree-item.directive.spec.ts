/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { userEvent } from "vitest/browser";

import { Resources } from "../../../../src/resources";
import { TreeItemHost } from "../../../fixtures/tree-item-host.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("TreeItemDirective", () => {
  let fixture: ComponentFixture<TreeItemHost>;
  let host: TreeItemHost;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(TreeItemHost);
    fixture.autoDetectChanges();
    host = fixture.componentInstance;
    await Wait.until(() => expect(host.items().length).toBe(4));
  });

  it("is a tree item at its level, says whether it is expanded, and makes only the tree's stop tabbable", () => {
    expect(host.keys.map(t => [host.item(t).element.getAttribute("role"), host.item(t).element.getAttribute("aria-level"),
      host.item(t).element.getAttribute("aria-expanded"), host.item(t).element.tabIndex])).toEqual([
      ["treeitem", "1", "true", 0], ["treeitem", "2", null, -1], ["treeitem", "1", "false", -1], ["treeitem", "3", null, -1]]);
  });

  it("gives the tree its label, parent and children", () => {
    expect([host.item("a1").getLabel(), host.item("a1").getParent()?.treeKey(), host.item("a").getChildren().map(t => t.treeKey()), host.item("b").getParent()])
      .toEqual(["Label a1", "a", ["a1"], null]);
  });

  it("belongs to the tree it is given, and counts as expanded only when it says so", () => {
    expect([host.keys.map(t => host.item(t).owner() === host.tree), host.keys.map(t => host.item(t).isExpanded())])
      .toEqual([[true, true, true, true], [true, false, false, false]]);
  });

  it("asks to expand only while collapsed, never as a leaf, and to collapse and activate whenever asked", () => {
    host.item("a").expand();
    host.item("a1").expand();
    host.item("b").expand();
    host.item("a").collapse();
    host.item("b").activate();

    expect(host.events).toEqual(["toggled b", "toggled a", "activated b"]);
  });

  it("becomes the tree's stop when it takes focus", async () => {
    host.item("b").focus();
    await Wait.until(() => expect(host.item("b").element.tabIndex).toBe(0));

    expect([TreeItemHost.focused, host.item("a").element.tabIndex]).toEqual(["b", -1]);
  });

  it("hands its own keys to the tree, opening, closing, activating and renaming, but not keys pressed inside it", async () => {
    host.item("b").focus();
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(`{${Resources.renameKey}}`);
    host.item("a").focus();
    await userEvent.keyboard("{ArrowLeft}");
    host.inner("a").focus();
    await userEvent.keyboard("{ArrowDown}");

    expect([host.events, document.activeElement === host.inner("a")]).toEqual([["toggled b", "activated b", "renamed b", "toggled a"], true]);
  });
});
