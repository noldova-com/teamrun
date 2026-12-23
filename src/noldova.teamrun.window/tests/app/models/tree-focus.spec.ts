/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { userEvent } from "vitest/browser";

import { Resources } from "../../../src/resources";
import { TreeFocusHost } from "../../fixtures/tree-focus-host.fixture";

describe("TreeFocus", () => {
  let fixture: ComponentFixture<TreeFocusHost>;
  let host: TreeFocusHost;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(TreeFocusHost);
    host = fixture.componentInstance;
    fixture.autoDetectChanges();
    await fixture.whenStable();
  });

  it("makes the first item its tab stop, or the preferred one once it is given", async () => {
    const first = host.tabStops;

    host.preferred.set("b");
    await fixture.whenStable();

    expect([first, host.tabStops, host.tree.stop()?.treeKey()]).toEqual([["a"], ["b"], "b"]);
  });

  it("finds an item's parent and children by their keys", () => {
    expect([host.tree.parentOf(host.item("a1"))?.treeKey(), host.tree.parentOf(host.item("a")), host.tree.childrenOf(host.item("a")).map(t => t.treeKey()),
      host.tree.childrenOf(host.item("b"))]).toEqual(["a", null, ["a1", "a2"], []]);
  });

  it("moves the tab stop to the item that takes focus, and on with the arrow keys", async () => {
    host.item("a1").focus();
    await fixture.whenStable();
    const taken = [TreeFocusHost.focused, host.tabStops];

    await userEvent.keyboard("{ArrowDown}");
    await fixture.whenStable();

    expect([taken, TreeFocusHost.focused, host.tabStops]).toEqual([["a1", ["a1"]], "a2", ["a2"]]);
  });

  it("asks to rename an item from the rename key alone, and leaves arrows with a modifier alone", async () => {
    host.item("a").focus();
    await userEvent.keyboard(`{${Resources.renameKey}}`);
    await userEvent.keyboard(`{Shift>}{${Resources.renameKey}}{/Shift}`);
    await userEvent.keyboard("{Control>}{ArrowDown}{/Control}");

    expect([host.renamed, TreeFocusHost.focused]).toEqual([["a"], "a"]);
  });

  it("names an item's next neighbour, or the one before for the last", () => {
    expect([host.tree.neighbourOf("a1"), host.tree.neighbourOf("b"), host.tree.neighbourOf("missing")]).toEqual(["a2", "a2", "a"]);
  });

  it("focuses an item after the next render", async () => {
    host.tree.focusLater("a2");
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TreeFocusHost.focused).toBe("a2");
  });

  it("refocuses a lost focus on its item", async () => {
    host.outside.focus();
    host.tree.focusIfLostLater("a1", () => host.outside);
    host.outside.blur();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TreeFocusHost.focused).toBe("a1");
  });

  it("refocuses a lost focus on the fallback once its item has gone", async () => {
    host.outside.focus();
    host.tree.focusIfLostLater("missing", () => host.outside);
    host.outside.blur();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TreeFocusHost.focused).toBe("Outside");
  });

  it("leaves focus that moved on to another item", async () => {
    host.item("b").focus();
    host.tree.focusIfLostLater("a1", () => host.outside);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TreeFocusHost.focused).toBe("b");
  });

  it("keeps focus on an item only when it was the focused one being left", async () => {
    host.item("a2").focus();
    host.tree.keepFocusLater("a2", host.item("a2").element);
    host.outside.focus();
    fixture.detectChanges();
    await fixture.whenStable();
    const kept = TreeFocusHost.focused;

    host.item("a2").focus();
    host.tree.keepFocusLater("a2", host.item("b").element);
    host.outside.focus();
    fixture.detectChanges();
    await fixture.whenStable();

    expect([kept, TreeFocusHost.focused]).toEqual(["a2", "Outside"]);
  });

  it("keeps the item that took focus as its stop over the preferred one", async () => {
    host.preferred.set("b");
    host.item("a1").focus();
    await fixture.whenStable();

    expect(host.tabStops).toEqual(["a1"]);
  });

  it("holds only its own items, in their order on the page whatever order it is given them in", async () => {
    host.reversed.set(true);
    await fixture.whenStable();

    expect([host.tree.neighbourOf("a1"), host.tree.neighbourOf("b"), host.tree.stop()?.treeKey(), host.other.neighbourOf("x"), host.other.stop()?.treeKey()])
      .toEqual(["a2", "a2", "a", "y", "x"]);
  });

  it("takes the rename key with Ctrl, Alt or Meta as no rename, and keeps the rename key's own default from the page", async () => {
    host.item("a").focus();
    await userEvent.keyboard(`{Control>}{${Resources.renameKey}}{/Control}`);
    await userEvent.keyboard(`{Alt>}{${Resources.renameKey}}{/Alt}`);
    await userEvent.keyboard(`{Meta>}{${Resources.renameKey}}{/Meta}`);
    const ignored = [...host.renamed];

    const passed = host.item("a").element.dispatchEvent(new KeyboardEvent("keydown", { key: Resources.renameKey, bubbles: true, cancelable: true }));

    expect([ignored, passed, host.renamed]).toEqual([[], false, ["a"]]);
  });

  it("asks to keep an item's tab from Enter with Ctrl or Meta alone, and keeps that key's own default from the page", async () => {
    host.item("a").focus();
    for (const keys of ["{Enter}", "{Control>}{Shift>}{Enter}{/Shift}{/Control}", "{Control>}{Alt>}{Enter}{/Alt}{/Control}",
      "{Control>}{Meta>}{Enter}{/Meta}{/Control}"])
      await userEvent.keyboard(keys);
    const ignored = [...host.kept];

    const passed = [{ ctrlKey: true }, { metaKey: true }].map(t =>
      host.item("a").element.dispatchEvent(new KeyboardEvent("keydown", { key: Resources.enterKey, bubbles: true, cancelable: true, ...t })));

    expect([ignored, passed, host.kept]).toEqual([[], [false, false], ["a", "a"]]);
  });

  it("leaves arrows with Alt or Meta to the page", async () => {
    host.item("a").focus();
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");
    await userEvent.keyboard("{Meta>}{ArrowDown}{/Meta}");

    expect(TreeFocusHost.focused).toBe("a");
  });

  it("leaves a lost focus on the page when neither the item nor a fallback is there", async () => {
    host.outside.focus();
    host.tree.focusIfLostLater("missing", () => null);
    host.outside.blur();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement).toBe(document.body);
  });

  it("keeps focus only for the named item, only when focus is on it or on the page, and refocuses it from the page", async () => {
    host.item("a2").focus();
    host.tree.keepFocusLater("a1", host.item("a2").element);
    host.outside.focus();
    fixture.detectChanges();
    await fixture.whenStable();
    const otherKey = TreeFocusHost.focused;

    host.outside.focus();
    host.tree.keepFocusLater("a2", host.outside);
    host.item("b").focus();
    fixture.detectChanges();
    await fixture.whenStable();
    const elsewhere = TreeFocusHost.focused;

    host.outside.blur();
    host.item("b").element.blur();
    host.tree.keepFocusLater("a2", document.body);
    fixture.detectChanges();
    await fixture.whenStable();

    expect([otherKey, elsewhere, TreeFocusHost.focused]).toEqual(["Outside", "b", "a2"]);
  });
});
