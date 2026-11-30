/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import { ProviderListComponent } from "../../../../src/app/components/provider-list/provider-list.component";
import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { ProviderListHost } from "../../../fixtures/provider-list-host.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ProviderListComponent", () => {
  let fixture: ComponentFixture<ProviderListHost>;
  let root: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(ProviderListHost);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    root = PartReads.elementOf(fixture.nativeElement);
  });

  it("says it is empty while it has no groups", () => {
    expect([PartReads.text(root, ".nol-teamrun-list-empty"), root.querySelector(".nol-teamrun-provider-groups")]).toEqual(["None yet.", null]);
  });

  it("heads each group with its name and count, and lists its rows labelled by the group", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([ProviderListHost.row("a1", "Desk"), ProviderListHost.row("a2", "Home")], [ProviderListHost.found()])]);
    await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-item")).toHaveLength(3));

    expect([PartReads.one(root, ".nol-teamrun-provider-groups").getAttribute("aria-label"), PartReads.text(root, ".nol-teamrun-group-name"),
      PartReads.text(root, ".nol-teamrun-group-count"), PartReads.one(root, ".nol-teamrun-provider-list").getAttribute("aria-label"),
      PartReads.texts(root, ".nol-teamrun-item-name"), PartReads.texts(root, ".test-step"), PartReads.texts(root, ".test-menu")])
      .toEqual(["Your providers", "Codex", "3", "Codex", ["Desk", "Home", "Found"], ["Sign in Desk", "Sign in Home"], ["Menu Desk", "Menu Home"]]);
  });

  it("lays a row out as name, plan, limits and then its step before its menu, all inside the row", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([ProviderListHost.row("a1", "Desk")])]);
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-item")).not.toBeNull());
    const item = PartReads.one(root, ".nol-teamrun-item").getBoundingClientRect();
    const boxes = [".nol-teamrun-item-name", ".nol-teamrun-plan-tag", ".nol-teamrun-limit", ".test-step", ".test-menu"].map(t => PartReads.one(root, t).getBoundingClientRect());

    expect([boxes.every((t, i) => i === 0 || (boxes[i - 1]?.right ?? Number.POSITIVE_INFINITY) <= t.left),
      boxes.every(t => t.left >= item.left && t.right <= item.right && t.top >= item.top && t.bottom <= item.bottom),
      PartReads.text(root, ".nol-teamrun-plan-tag"), PartReads.text(root, ".nol-teamrun-limit-label"), PartReads.text(root, ".nol-teamrun-meter-text"),
      PartReads.one(root, ".nol-teamrun-meter").classList.contains("nol-teamrun-meter-warning")]).toEqual([true, true, "Pro", "5h", "40%", true]);
  });

  it("marks a failed row and names the provider it shares a sign-in with", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([ProviderListHost.row("a1", "Desk", true), ProviderListHost.row("a2", "Home", false, "Desk")])]);
    await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-item")).toHaveLength(2));

    expect([[...root.querySelectorAll(".nol-teamrun-item")].map(t => t.classList.contains("nol-teamrun-item-failed")),
      PartReads.text(root, ".nol-teamrun-account-failed"), PartReads.text(root, ".nol-teamrun-same-account")])
      .toEqual([[true, false], "Not logged in.", Resources.formatSameSignIn("Desk")]);
  });

  it("puts its question in place of the account, plan and limits of the row it asks about", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([ProviderListHost.row("a1", "Desk")])]);
    fixture.componentInstance.asking.set("a1");
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-question")).not.toBeNull());

    expect([PartReads.one(root, ".nol-teamrun-question").id, PartReads.text(root, ".nol-teamrun-question"),
      root.querySelector(".nol-teamrun-account, .nol-teamrun-plan-tag, .nol-teamrun-limit"), PartReads.one(root, ".nol-teamrun-item").classList.contains("nol-teamrun-asking")])
      .toEqual([ProviderListComponent.questionIdOf("a1"), "Remove it?", null, true]);
  });

  it("shows a found profile's folder and its state with its plan", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([], [ProviderListHost.found()])]);
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-found-item")).not.toBeNull());

    expect([PartReads.text(root, ".nol-teamrun-found-folder"), PartReads.text(root, ".nol-teamrun-found-account"), PartReads.text(root, ".nol-teamrun-found-state")])
      .toEqual(["D:\\profiles\\found", "you@example.com", `Not added${Resources.titleSeparator}Plus`]);
  });
});
