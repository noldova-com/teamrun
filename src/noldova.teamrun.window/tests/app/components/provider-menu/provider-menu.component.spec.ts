/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, MethodName, ProviderEnabledParams } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { ProviderMenuPart } from "../../../fixtures/provider-menu-part.fixture";
import { ProviderStepPart } from "../../../fixtures/provider-step-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ProviderMenuComponent", () => {
  let part: ProviderMenuPart;

  afterEach(async () => {
    await part.closeAsync();
    part.release();
  });

  it("opens a menu named for the provider from its button, below the button and ending with Remove below its separator", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));
    const menu = await part.openAsync();
    const trigger = part.trigger.getBoundingClientRect();
    const remove = PartReads.one(menu, ".nol-teamrun-remove");

    expect([part.trigger.getAttribute("aria-label"), menu.getAttribute("aria-label"), menu.getBoundingClientRect().top >= trigger.bottom,
      PartReads.texts(menu, "button[nol-menu-item] .nol-menu-item-label").at(-1),
      PartReads.one(menu, "nol-menu-separator").getBoundingClientRect().bottom <= remove.getBoundingClientRect().top])
      .toEqual([Resources.formatProviderMenu("Desk"), Resources.formatProviderMenu("Desk"), true, Resources.removeProviderLabel, true]);
  });

  it("offers edit, check, the profile folder, disable and remove for an enabled provider", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));

    expect(await part.labelsAsync()).toEqual(expect.arrayContaining([Resources.editProviderMenuLabel, Resources.checkProviderLabel, Resources.showProfileFolderLabel,
      Resources.disableProviderLabel, Resources.removeProviderLabel]));
  });

  it("offers Enable and no check for a disabled provider", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn).withEnabled(false));
    const labels = await part.labelsAsync();

    expect([labels.includes(Resources.enableProviderLabel), labels.includes(Resources.disableProviderLabel), labels.includes(Resources.checkProviderLabel)])
      .toEqual([true, false, false]);
  });

  it("disables the provider from its menu", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));

    await part.chooseAsync(".nol-teamrun-disable");
    await Wait.until(() => expect(part.context.count(MethodName.ProviderSetEnabled)).toBe(1));

    expect(ProviderEnabledParams.fromJson(part.context.parametersOf(MethodName.ProviderSetEnabled))).toMatchObject({ providerId: "a1", enabled: false });
  });

  it("asks its owner to remove the provider", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));

    await part.chooseAsync(".nol-teamrun-remove");

    expect(part.removals).toEqual(["a1"]);
  });
});
