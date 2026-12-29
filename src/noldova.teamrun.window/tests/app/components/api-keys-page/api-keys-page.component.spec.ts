/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { ApiKey, ApiKeyCreateParams, ApiKeyIdParams, ApiKeyVendor, ErrorCode, EventName, MethodName, Provider } from "@noldova/teamrun.protocol";
import { DefaultTheme, SelectOption, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { KeyringWait } from "../../../../src/app/models/keyring-wait";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ApiKeysPage } from "../../../fixtures/api-keys-page.fixture";
import { ConfirmDialogPart } from "../../../fixtures/confirm-dialog-part.fixture";
import { FirstLine } from "../../../fixtures/first-line.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ApiKeysPageComponent", () => {
  const value = "placeholder-value-not-a-key";
  const work = new ApiKey("k1", ApiKeyVendor.Anthropic, "Work", "2026-12-09T10:00:00.000Z", "2026-12-09T10:00:00.000Z");
  const home = new ApiKey("k2", ApiKeyVendor.OpenAI, "home", "2026-12-09T11:00:00.000Z", "2026-12-09T11:00:00.000Z");
  let page: ApiKeysPage;

  const removeAsync = async (id: string): Promise<void> => {
    await userEvent.click(page.one(".nol-teamrun-api-key-remove", page.row(id)));
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
  };

  beforeEach(() => {
    page = new ApiKeysPage([work, home], [SampleData.provider.withApiKey("k1")]);
  });

  afterEach(() => {
    ChatStoreService.release(page.context);
    AppearanceFixture.reset();
  });

  it("lists each key by name with its vendor, a masked value and the providers that use it, and never a value", async () => {
    await page.openAsync();

    expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["home", "Work"]);
    expect(page.texts(".nol-teamrun-api-key-description")).toEqual([
      "OpenAI key ••••••••. No provider uses it.",
      `Anthropic key ••••••••. Used by ${SampleData.provider.label}.`
    ]);
    expect(page.one(".nol-teamrun-api-key-remove", page.row("k1")).getAttribute("aria-label")).toBe("Remove Work");
    expect(page.field(".nol-teamrun-api-key-value").type).toBe("password");
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    PointedRow.applyLook();
    await page.openAsync();

    for (const id of ["k1", "k2"])
      expect(await PointedRow.changesAsync(page.row(id))).toEqual([]);
  });

  it("saves a new key's value in the secret store and sends the runtime part only its vendor, name and reference, then clears the fields", async () => {
    await page.openAsync();

    await page.addAsync("  Team  ", value);

    await Wait.until(() => expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["home", "Team", "Work"]));
    const params = ApiKeyCreateParams.fromJson(Required.of(page.context.parametersOf(MethodName.ApiKeyCreate)));
    expect([params.vendor, params.label]).toEqual([ApiKeyVendor.Anthropic, "Team"]);
    expect(params.reference).toMatch(/^teamrun\.apiKey[0-9a-f]{32}$/u);
    expect(page.context.secretStore.values.get(params.reference)).toBe(value);
    expect(page.sent().includes(value)).toBe(false);
    expect(Required.of(page.element().textContent).includes(value)).toBe(false);
    expect([page.field(".nol-teamrun-api-key-label").value, page.field(".nol-teamrun-api-key-value").value]).toEqual(["", ""]);
  });

  it("adds nothing without a name and a value", async () => {
    await page.openAsync();

    await userEvent.type(page.field(".nol-teamrun-api-key-label"), "Team");
    page.typeElsewhere(".nol-teamrun-api-key-value");
    await userEvent.keyboard("{Enter}");

    expect([page.context.count(MethodName.ApiKeyCreate), page.context.secretStore.values.size]).toEqual([0, 0]);
    expect(page.one(".nol-teamrun-api-key-add-button").getAttribute("aria-disabled")).toBe("true");
  });

  it("removes the saved value again when the runtime part refuses the key, says why and keeps what was typed", async () => {
    await page.openAsync();
    page.context.refuse(MethodName.ApiKeyCreate, ErrorCode.Conflict, "That reference is already a key's.");

    await page.addAsync("Team", value);

    await Wait.until(() => expect(page.texts(".nol-teamrun-error-text")).toEqual(["That reference is already a key's."]));
    expect([page.context.secretStore.values.size, page.context.secretStore.removed.length]).toEqual([0, 1]);
    expect(page.field(".nol-teamrun-api-key-label").value).toBe("Team");
  });

  it("offers only the vendors some provider type takes", async () => {
    await page.openAsync();

    expect(page.vendors().options().filter((t): t is SelectOption => t instanceof SelectOption).map(t => t.title)).toEqual(["Anthropic", "OpenAI"]);
  });

  it("offers each vendor the provider types take once, in the vendors' order", async () => {
    ChatStoreService.release(page.context);
    page = new ApiKeysPage([], [], [ApiKeysPage.keyed(SampleData.codex, [ApiKeyVendor.OpenAI, ApiKeyVendor.Anthropic]),
      ApiKeysPage.keyed(SampleData.claude, [ApiKeyVendor.Anthropic])]);
    await page.openAsync();

    expect(page.vendors().options().filter((t): t is SelectOption => t instanceof SelectOption).map(t => t.title)).toEqual(["Anthropic", "OpenAI"]);
  });

  it("offers no vendor and adds no key while no provider type takes one", async () => {
    ChatStoreService.release(page.context);
    page = new ApiKeysPage([work], [], [SampleData.claude, SampleData.codex]);
    await page.openAsync();

    await page.addAsync("Team", value);
    await page.settleAsync();

    expect(page.vendors().options()).toEqual([]);
    expect(page.context.count(MethodName.ApiKeyCreate)).toBe(0);
    expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["Work"]);
  });

  it("adds a key of the vendor chosen, and an Anthropic one for a choice it doesn't list", async () => {
    await page.openAsync();

    page.vendors().valueChange.emit(ApiKeyVendor.OpenAI);
    await page.addAsync("Team", value);
    await Wait.until(() => expect(page.context.count(MethodName.ApiKeyCreate)).toBe(1));
    page.vendors().valueChange.emit("elsewhere");
    await page.addAsync("Spare", value);
    await Wait.until(() => expect(page.context.count(MethodName.ApiKeyCreate)).toBe(2));

    expect(page.keys.slice(2).map(t => [t.label, t.vendor])).toEqual([["Team", ApiKeyVendor.OpenAI], ["Spare", ApiKeyVendor.Anthropic]]);
  });

  it("sends no rename for a blank or unchanged name or on Cancel, and keeps the name open when the runtime part refuses it", async () => {
    await page.openAsync();

    await page.renameAsync("k1", "");
    expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["home"]);
    await userEvent.click(page.one(".nol-teamrun-api-key-cancel", page.row("k1")));
    await page.renameAsync("k1", "Work");
    await Wait.until(() => expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["home", "Work"]));
    page.context.refuse(MethodName.ApiKeyRename, ErrorCode.Conflict, "Another key has that name.");
    await page.renameAsync("k1", "home");

    await Wait.until(() => expect(page.texts(".nol-teamrun-error-text")).toEqual(["Another key has that name."]));
    expect([page.context.count(MethodName.ApiKeyRename), page.field(".nol-teamrun-api-key-new-name", page.row("k1")).value]).toEqual([1, "home"]);
  });

  it("keeps a key of a vendor TeamRun no longer offers listed as not used, with Remove and no Rename", async () => {
    page.keys = [work, ApiKey.fromJson({ ...home.toJson(), vendor: "Google" })];
    await page.openAsync();

    expect(page.texts(".nol-teamrun-api-key-description")).toEqual([
      "Not used: TeamRun no longer offers this vendor",
      `Anthropic key ••••••••. Used by ${SampleData.provider.label}.`
    ]);
    expect(page.row("k2").querySelector(".nol-teamrun-api-key-rename-start")).toBeNull();
    await removeAsync("k2");

    await Wait.until(() => expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["Work"]));
    expect(ApiKeyIdParams.fromJson(Required.of(page.context.parametersOf(MethodName.ApiKeyRemove))).apiKeyId).toBe("k2");
  });

  it.each([
    { labels: [], users: "" },
    { labels: ["Main"], users: " The provider Main uses it and goes back to its own sign-in." },
    { labels: ["Main", "Second", "Third"], users: " The providers Main, Second and Third use it and go back to their own sign-ins." }
  ])("asks before it removes a key that $labels use, and keeps it on Cancel", async ({ labels, users }) => {
    page = new ApiKeysPage([work, home], labels.map((t, i) => Provider.fromJson({ ...SampleData.provider.toJson(), id: `a${i}`, label: t, apiKeyId: "k1" })));
    await page.openAsync();
    const button = page.one(".nol-teamrun-api-key-remove", page.row("k1"));

    await userEvent.click(button);
    const dialog = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(false);

    expect([dialog.title, dialog.confirmLabel, dialog.isOpenedOnCancel]).toEqual(["Remove API key", "Remove", true]);
    expect(dialog.text).toContain(
      `Remove the API key Work? TeamRun deletes its value for good, so if the vendor showed it only once, you'd need a new key.${users}`);
    await Wait.until(() => expect(document.activeElement).toBe(button));
    expect([page.context.count(MethodName.ApiKeyRemove), page.texts(".nol-teamrun-api-key-name")]).toEqual([0, ["home", "Work"]]);
  });

  it("says why a key can't be removed and keeps it listed", async () => {
    await page.openAsync();
    page.context.refuse(MethodName.ApiKeyRemove, ErrorCode.NotFound, "That key is gone.");

    await removeAsync("k2");

    await Wait.until(() => expect(page.texts(".nol-teamrun-error-text")).toEqual(["That key is gone."]));
    expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["home", "Work"]);
  });

  it("says after two seconds what the system waits for while a key is saved, and no longer once it's saved", async () => {
    let answer: () => void = () => undefined;
    page.context.secretStore.hold = new Promise(resolve => answer = resolve);
    await page.openAsync();
    await page.addAsync("Team", value);
    await Wait.until(() => expect(page.clock.remaining).toEqual([2000]));

    page.clock.advance(1999);
    await page.settleAsync();
    const before = page.texts(".nol-teamrun-keyring-waiting");
    page.clock.advance(1);
    await page.settleAsync();
    const waiting = page.texts(".nol-teamrun-keyring-waiting[role=status]");
    answer();

    await Wait.until(() => expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["home", "Team", "Work"]));
    await Wait.until(() => expect(page.texts(".nol-teamrun-keyring-waiting")).toEqual([]));
    expect([before, waiting, page.clock.remaining]).toEqual([[], [KeyringWait.textOf(navigator.platform, "Saving the API key…")], []]);
  });

  it("says after two seconds what the system waits for while a key is removed", async () => {
    page.context.answer(MethodName.ApiKeyRemove, () => new Promise(() => undefined));
    await page.openAsync();
    await removeAsync("k2");
    await Wait.until(() => expect(page.clock.remaining).toEqual([2000]));

    page.clock.advance(2000);
    await page.settleAsync();

    expect(page.texts(".nol-teamrun-keyring-waiting")).toEqual([KeyringWait.textOf(navigator.platform, "Removing the API key…")]);
  });

  it("stops counting the wait when the page closes", async () => {
    page.context.answer(MethodName.ApiKeyRemove, () => new Promise(() => undefined));
    await page.openAsync();
    await removeAsync("k2");
    await Wait.until(() => expect(page.clock.remaining).toEqual([2000]));

    page.close();

    expect(page.clock.remaining).toEqual([]);
  });

  it("renames a key in place and removes one through the runtime part", async () => {
    await page.openAsync();

    await userEvent.click(page.one(".nol-teamrun-api-key-rename-start", page.row("k1")));
    await userEvent.clear(page.field(".nol-teamrun-api-key-new-name", page.row("k1")));
    await userEvent.type(page.field(".nol-teamrun-api-key-new-name", page.row("k1")), "Office");
    await userEvent.click(page.one(".nol-teamrun-api-key-save", page.row("k1")));
    await Wait.until(() => expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["home", "Office"]));
    await removeAsync("k2");

    await Wait.until(() => expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["Office"]));
    expect(ApiKeyIdParams.fromJson(Required.of(page.context.parametersOf(MethodName.ApiKeyRemove))).apiKeyId).toBe("k2");
  });

  it("says when the keys can't be read and lists them on Retry, and lists them again when they change", async () => {
    page.unreadable = true;
    await page.openAsync();
    expect(page.texts(".nol-teamrun-read-failed .nol-teamrun-error-text")).toEqual(["The runtime is restarting."]);

    page.unreadable = false;
    await userEvent.click(page.one(".nol-teamrun-retry-read"));
    await Wait.until(() => expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["home", "Work"]));
    page.keys = [work];
    page.context.emit(EventName.ApiKeysChanged, null);

    await Wait.until(() => expect(page.texts(".nol-teamrun-api-key-name")).toEqual(["Work"]));
  });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark])
    it(`stands a key's buttons on its first line, with the same space above its first line as below its last (${mode})`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await page.openAsync();

      for (const id of ["k1", "k2"]) {
        const row = page.row(id);
        const [box, text] = [row.getBoundingClientRect(), page.one(".nol-teamrun-api-key-text", row).getBoundingClientRect()];
        FirstLine.expectButtonOn(row, ".nol-teamrun-api-key-name", ".nol-teamrun-api-key-rename-start");
        FirstLine.expectButtonOn(row, ".nol-teamrun-api-key-name", ".nol-teamrun-api-key-remove");
        expect(Math.abs(text.top - box.top - (box.bottom - text.bottom))).toBeLessThanOrEqual(1);
      }
    });
});
