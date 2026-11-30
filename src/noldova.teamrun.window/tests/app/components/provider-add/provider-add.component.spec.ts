/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MethodName, ProviderCreateParams } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { ProviderAddPart } from "../../../fixtures/provider-add-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ProviderAddComponent", () => {
  let part: ProviderAddPart;

  afterEach(() => part.release());

  it("offers a card for each type and an ACP agent, chooses the first free one, and names the new provider", async () => {
    part = await ProviderAddPart.createAsync();
    const name = Resources.nextProviderName(["Work"]);

    expect([PartReads.texts(part.root, ".nol-teamrun-kind-card-name"), part.pressed, part.nameField.value, part.text(".nol-teamrun-shown-as"),
      part.nameField.getAttribute("aria-describedby"), part.save.textContent?.trim(), part.save.disabled])
      .toEqual([["Codex", "Claude Code", Resources.acpCardName], ["Codex"], name, Resources.formatShownAs(name, "Codex"), "nol-teamrun-shown-as",
        Resources.addOnlyLabel, false]);
  });

  it("lays its cards out in a row inside the panel, with Cancel before Add at the foot", async () => {
    part = await ProviderAddPart.createAsync();
    const panel = part.one(".nol-teamrun-add-panel").getBoundingClientRect();
    const cards = [...part.root.querySelectorAll(".nol-teamrun-kind-card")].map(t => t.getBoundingClientRect());
    const cancel = part.one(".nol-teamrun-add-cancel").getBoundingClientRect();
    const add = part.save.getBoundingClientRect();

    expect([cards.every((t, i) => i === 0 || (cards[i - 1]?.right ?? Number.POSITIVE_INFINITY) <= t.left), cards.every(t => t.left >= panel.left && t.right <= panel.right),
      cancel.right <= add.left, add.right <= panel.right, add.top >= (cards[0]?.bottom ?? Number.POSITIVE_INFINITY)]).toEqual([true, true, true, true, true]);
    AppearanceFixture.expectPixels(cards[0]?.top ?? 0, cards[1]?.top ?? 1);
    AppearanceFixture.expectPixels(cancel.top, add.top);
  });

  it("moves the choice to another card and shows the name as that type", async () => {
    part = await ProviderAddPart.createAsync();

    part.card("Claude Code").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Claude Code"]));

    expect(part.text(".nol-teamrun-shown-as")).toBe(Resources.formatShownAs(part.nameField.value, "Claude Code"));
  });

  it("uses a chosen existing folder and names it", async () => {
    part = await ProviderAddPart.createAsync("D:\\mine");

    part.one(".nol-teamrun-use-folder").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-folder-text")).toBe(Resources.formatExistingFolderNote("D:\\mine")));

    expect(part.save.textContent?.trim()).toBe(Resources.addOnlyLabel);
  });

  it("adds the provider with its type, name and folder, and closes", async () => {
    part = await ProviderAddPart.createAsync("D:\\mine");
    part.one(".nol-teamrun-use-folder").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-folder-text")).toBe(Resources.formatExistingFolderNote("D:\\mine")));
    part.nameField.value = "Laptop";
    part.nameField.dispatchEvent(new Event("input"));

    part.save.click();
    await Wait.until(() => expect(part.closed).toBe(1));

    expect(ProviderCreateParams.fromJson(part.context.parametersOf(MethodName.ProviderCreate))).toMatchObject({ kind: "codex", label: "Laptop", profileDir: "D:\\mine" });
  });

  it("shows a failed add under the form and stays open", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.fail(MethodName.ProviderCreate, "Folder taken"));

    part.save.click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-error")).not.toBeNull());

    expect([part.closed, part.save.disabled]).toEqual([0, false]);
  });

  it("closes from Cancel and from Escape", async () => {
    part = await ProviderAddPart.createAsync();

    part.one(".nol-teamrun-add-cancel").click();
    part.nameField.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    expect(part.closed).toBe(2);
  });
});
