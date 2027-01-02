/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { vi } from "vitest";
import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { ErrorCode, EventName, Instruction, InstructionEditParams, InstructionKey, InstructionKeyParams, MethodName } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme, PointerFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FirstLine } from "../../../fixtures/first-line.fixture";
import { InstructionsPage } from "../../../fixtures/instructions-page.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RowBand } from "../../../fixtures/row-band.fixture";
import { RowInView } from "../../../fixtures/row-in-view.fixture";
import { SaveKeyCase } from "../../../fixtures/save-key-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("InstructionsPageComponent", () => {
  let page: InstructionsPage;

  beforeEach(() => {
    page = new InstructionsPage();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    AppearanceFixture.reset();
    ChatStoreService.release(page.context);
  });

  it("lists each text by name with when it's sent and its status, Edit only where it can change and Reset only where it did", async () => {
    await page.openAsync();

    expect(page.texts(".nol-teamrun-instruction-name")).toEqual(["Plan tool", "Scratch folder", "Chat title"]);
    expect(page.texts(".nol-teamrun-instruction-status")).toEqual(["Default", "Edited", `${Resources.instructionLockGlyph} Locked`]);
    expect(page.texts(".nol-teamrun-instruction-marker")).toEqual([Resources.instructionEditedGlyph]);
    expect(page.texts(".nol-teamrun-instruction-actions button", page.row(InstructionKey.Plan))).toEqual(["Edit"]);
    expect(page.texts(".nol-teamrun-instruction-actions button", page.row(InstructionKey.Scratch))).toEqual(["Reset", "Edit"]);
    expect(page.texts(".nol-teamrun-instruction-actions button", page.row(InstructionKey.Title))).toEqual([]);
    expect(page.texts(".nol-teamrun-instruction-changed")).toEqual([`${Resources.instructionEditedGlyph} default changed`]);
    expect(page.one(".nol-teamrun-instructions-reset-all").hasAttribute("disabled")).toBe(false);
  });

  it("keeps an edited row's status beside its default changed button, in the warning color, and its Reset and Edit on its name's line", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    await page.openAsync();
    page.element().style.display = "block";
    page.element().style.width = "960px";
    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-actions button", page.row(InstructionKey.Scratch))).toEqual(["Reset", "Edit"]));
    const [reset, edit] = [...page.row(InstructionKey.Scratch).querySelectorAll(".nol-teamrun-instruction-actions button")].map(t => t.getBoundingClientRect());

    const [status, changed, name, label] = [".nol-teamrun-instruction-status", ".nol-teamrun-instruction-changed", ".nol-teamrun-instruction-name",
      ".nol-teamrun-instruction-actions button"].map(t => FirstLine.middleOf(page.one(t, page.row(InstructionKey.Scratch))));
    const probe = page.element().appendChild(document.createElement("span"));
    probe.style.color = "var(--nol-warning)";
    const warning = getComputedStyle(probe).color;
    probe.remove();

    expect(Math.abs(Required.of(status) - Required.of(changed))).toBeLessThanOrEqual(1);
    expect(Math.abs(Required.of(name) - Required.of(label))).toBeLessThanOrEqual(1);
    expect([Required.of(reset).top, Required.of(reset).right < Required.of(edit).left]).toEqual([Required.of(edit).top, true]);
    expect(getComputedStyle(page.one(".nol-teamrun-instruction-changed")).color).toBe(warning);
  });

  it("opens a row to its text, and a locked row with the reason it stays as it is", async () => {
    await page.openAsync();

    await userEvent.click(page.one(".nol-teamrun-instruction-name", page.row(InstructionKey.Scratch)));
    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-detail nol-markdown-document").length).toBe(1));
    const scratch = Required.of(page.detail().textContent);
    page.one<HTMLElement>(".nol-teamrun-instruction-name", page.row(InstructionKey.Title)).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    const note = `${Resources.instructionLockGlyph} ${Resources.instructionLockedNote}`;
    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-locked-note")).toEqual([note]));

    expect(scratch.includes("{scratch folder}")).toBe(true);
    expect(page.one(".nol-teamrun-instruction-name", page.row(InstructionKey.Title)).getAttribute("aria-expanded")).toBe("true");
    expect(page.one(".nol-teamrun-instruction-name", page.row(InstructionKey.Scratch)).getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(page.one(".nol-teamrun-instruction-name", page.row(InstructionKey.Title)));
    await Wait.until(() => expect(page.element().querySelector(".nol-teamrun-instruction-detail")).toBeNull());
  });

  for (const mode of AppearanceFixture.modes)
    it(`shows an open row and what it opened as one band of one color, with the same ends, the pointer on either or not, in ${mode} mode`, async () => {
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      await page.openAsync();
      page.element().style.display = "block";
      page.element().style.padding = "24px";
      const selected = AppearanceFixture.readColor(FixtureTheme.theme, mode, "selected");
      const band = RowBand.around(page.one("table"), AppearanceFixture.measureLook("space-2"), selected);
      const search = page.one(".nol-teamrun-instructions-search");

      for (const open of [(): Promise<void> => userEvent.click(page.one(".nol-teamrun-instruction-name", page.row(InstructionKey.Scratch))),
        (): Promise<void> => userEvent.click(page.button("Edit", page.row(InstructionKey.Scratch))),
        (): Promise<void> => userEvent.click(page.one(".nol-teamrun-instruction-changed", page.row(InstructionKey.Scratch)))]) {
        await open();
        await Wait.until(() => expect(page.element().querySelector(".nol-teamrun-instruction-detail")).not.toBeNull());
        for (const hovered of [search, page.row(InstructionKey.Scratch), page.detail()]) {
          await PointerFixture.hoverAsync(hovered, { isForced: true });
          expect([hovered, page.row(InstructionKey.Scratch), page.detail()].map(t => t.matches(":hover")))
            .toEqual([true, hovered === page.row(InstructionKey.Scratch), hovered === page.detail()]);
          expect([RowBand.of(page.row(InstructionKey.Scratch)), RowBand.of(page.detail())]).toEqual([band, band]);
        }
      }
      await PointerFixture.hoverAsync(search, { isForced: true });
      expect([search.matches(":hover"), page.detail().matches(":hover")]).toEqual([true, false]);
    });

  it("sets when each text is sent and its status under its name on one baseline, a locked row's and an edited one's too", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    await page.openAsync();
    page.element().style.display = "block";
    page.element().style.width = "960px";
    await document.fonts.ready;

    for (const key of [InstructionKey.Plan, InstructionKey.Scratch, InstructionKey.Title]) {
      const row = page.row(key);
      const [when, status] = [".nol-teamrun-instruction-when", ".nol-teamrun-instruction-status"].map(t => page.textTop(page.one(t, row)));
      expect(Math.abs(Required.of(when) - Required.of(status)), key).toBeLessThanOrEqual(0.5);
      expect(page.one(".nol-teamrun-instruction-facts", row).textContent).toMatch(/^\s*\S[^·]*\S\s+·\s+\S/u);
      expect(Required.of(when), key).toBeGreaterThanOrEqual(page.one(".nol-teamrun-instruction-name", row).getBoundingClientRect().bottom);
    }
  });

  it("keeps every row's words and buttons in view, its facts under its name, as the page narrows to Settings' least width and widens again", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    await page.openAsync();
    await document.fonts.ready;

    await RowInView.expectResizedAsync(page.element(), () => [InstructionKey.Plan, InstructionKey.Scratch, InstructionKey.Title].map(t => page.row(t)),
      ".nol-teamrun-instruction-name", ".nol-teamrun-instruction-facts", [1, 2, 0]);
    expect(page.texts(".nol-teamrun-instruction-changed")).toHaveLength(1);
  });

  for (const width of [144, 300, 420, 700, 1000])
    it(`starts an edited row's name where the others start, its dot after the last word, and keeps the separator with the status, at ${width}px`, async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      await page.openAsync();
      page.element().style.display = "block";
      page.element().style.width = `${width}px`;
      await document.fonts.ready;

      const [plain, edited, locked] = [InstructionKey.Plan, InstructionKey.Scratch, InstructionKey.Title].map(t => page.row(t));
      const lefts = [plain, edited, locked].map(t => page.one(".nol-teamrun-instruction-name", Required.of(t)).getBoundingClientRect().left);
      expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThanOrEqual(0.5);
      const words = Required.of([...page.one(".nol-teamrun-instruction-name", Required.of(edited)).getClientRects()].at(-1));
      const dot = page.one(".nol-teamrun-instruction-marker", Required.of(edited)).getBoundingClientRect();
      expect(dot.left).toBeGreaterThanOrEqual(words.right);
      expect(dot.left - words.right).toBeLessThanOrEqual(8);
      expect(Math.abs(dot.top + dot.bottom - words.top - words.bottom) / 2).toBeLessThanOrEqual(2);
      for (const row of [plain, edited, locked]) {
        const state = page.one(".nol-teamrun-instruction-state", Required.of(row));
        expect([state.getClientRects().length, state.textContent?.trim().startsWith("·")]).toEqual([1, true]);
      }
    });

  it("colors an open text's Markdown, and shows it formatted in its preview", async () => {
    page.instructions = [new Instruction(InstructionKey.Plan, "Plan tool", "Every turn", "# Plans\n\nKeep **all** steps.", null, null, false, [])];
    await page.openAsync();

    await userEvent.click(page.one(".nol-teamrun-instruction-name", page.row(InstructionKey.Plan)));
    await Wait.until(() => expect(page.texts(".nol-code-block-body .nol-code-meta", page.detail())).toEqual(["# Plans"]), MarkdownWait.coldImport);
    await userEvent.click(page.one(".nol-markdown-document-view", page.detail()));

    await Wait.until(() => expect(page.texts(".nol-markdown-document-preview strong", page.detail())).toEqual(["all"]));
  });

  it("mutes when each text is sent under its name", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    await page.openAsync();

    expect(getComputedStyle(page.one(".nol-teamrun-instruction-when")).color).toBe(AppearanceFixture.readColor(FixtureTheme.theme, ThemeMode.Light, "text-muted"));
    expect(getComputedStyle(page.one(".nol-teamrun-instruction-name")).color).not.toBe(getComputedStyle(page.one(".nol-teamrun-instruction-when")).color);
  });

  for (const { platform, keys, pressed } of [new SaveKeyCase("MacIntel", "⌘↩", "{Meta>}{Enter}{/Meta}"),
    new SaveKeyCase("Win32", "Ctrl+Enter", "{Control>}{Enter}{/Control}")])
    it(`names ${platform}'s own save keys under the editor, and saves with them`, async () => {
      vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);
      await page.openAsync();

      await userEvent.click(page.button("Edit", page.row(InstructionKey.Plan)));
      expect(page.texts(".nol-markdown-editor-keys")[0]?.startsWith(`${keys} `)).toBe(true);
      const field = page.one<HTMLTextAreaElement>(".nol-markdown-editor-field");
      await userEvent.clear(field);
      await userEvent.type(field, "Keep a short plan.");
      await userEvent.keyboard(pressed);

      await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-status")[0]).toBe("Edited"));
    });

  it("saves an edited text for every teammate and shows the row as edited", async () => {
    await page.openAsync();

    await userEvent.click(page.button("Edit", page.row(InstructionKey.Plan)));
    const field = page.one<HTMLTextAreaElement>(".nol-markdown-editor-field");
    await userEvent.clear(field);
    await userEvent.type(field, "Keep a short plan.");
    await userEvent.click(page.one(".nol-markdown-editor-save"));

    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-status")[0]).toBe("Edited"));
    const params = InstructionEditParams.fromJson(Required.of(page.context.parametersOf(MethodName.InstructionEdit)));
    expect([params.key, params.text]).toEqual([InstructionKey.Plan, "Keep a short plan."]);
    expect(page.element().querySelector(".nol-markdown-editor-field")).toBeNull();
  });

  it("keeps the editor open with TeamRun's reason when it refuses the text", async () => {
    await page.openAsync();
    page.context.refuse(MethodName.InstructionEdit, ErrorCode.InvalidParams, "Keep {scratch folder} in the text: TeamRun fills it in.");

    await userEvent.click(page.button("Edit", page.row(InstructionKey.Scratch)));
    await userEvent.type(page.one<HTMLTextAreaElement>(".nol-markdown-editor-field"), " More.");
    await userEvent.click(page.one(".nol-markdown-editor-save"));

    await Wait.until(() => expect(page.texts("nol-field-message")).toEqual(["Keep {scratch folder} in the text: TeamRun fills it in."]));
    expect(page.one<HTMLTextAreaElement>(".nol-markdown-editor-field").value.endsWith(" More.")).toBe(true);
  });

  it("asks before it drops unsaved changes, and drops none it wasn't allowed to", async () => {
    await page.openAsync();
    await userEvent.click(page.button("Edit", page.row(InstructionKey.Plan)));
    await userEvent.click(page.one(".nol-markdown-editor-cancel"));
    await Wait.until(() => expect(page.element().querySelector(".nol-markdown-editor-field")).toBeNull());

    await userEvent.click(page.button("Edit", page.row(InstructionKey.Plan)));
    await userEvent.type(page.one<HTMLTextAreaElement>(".nol-markdown-editor-field"), " Now.");
    await userEvent.click(page.one(".nol-markdown-editor-cancel"));
    await Wait.until(() => expect(page.inDialog(".nol-dialog-title").textContent?.trim()).toBe(Resources.instructionDiscardTitle));
    page.inDialog<HTMLButtonElement>(".nol-teamrun-cancel").click();
    await Wait.until(() => expect(document.querySelector("nol-dialog")).toBeNull());
    const kept = page.one<HTMLTextAreaElement>(".nol-markdown-editor-field").value;
    await userEvent.click(page.one(".nol-markdown-editor-cancel"));
    await Wait.until(() => expect(document.querySelector("nol-dialog .nol-teamrun-confirm")).not.toBeNull());
    page.inDialog<HTMLButtonElement>(".nol-teamrun-confirm").click();

    await Wait.until(() => expect(page.element().querySelector(".nol-markdown-editor-field")).toBeNull());
    expect(kept).toBe("Keep a plan. Now.");
    expect(page.context.count(MethodName.InstructionEdit)).toBe(0);
  });

  it("asks before a reset drops the open editor's unsaved changes", async () => {
    await page.openAsync();
    await userEvent.click(page.button("Edit", page.row(InstructionKey.Scratch)));
    await userEvent.type(page.one<HTMLTextAreaElement>(".nol-markdown-editor-field"), " More.");

    await userEvent.click(page.one(".nol-teamrun-instructions-reset-all"));
    await Wait.until(() => expect(page.inDialog(".nol-dialog-title").textContent?.trim()).toBe(Resources.instructionDiscardTitle));
    page.inDialog<HTMLButtonElement>(".nol-teamrun-cancel").click();
    await Wait.until(() => expect(document.querySelector("nol-dialog")).toBeNull());
    const kept = page.one<HTMLTextAreaElement>(".nol-markdown-editor-field").value;
    await userEvent.click(page.button("Reset", page.row(InstructionKey.Scratch)));
    await Wait.until(() => expect(document.querySelector("nol-dialog .nol-teamrun-confirm")).not.toBeNull());
    page.inDialog<HTMLButtonElement>(".nol-teamrun-confirm").click();

    await Wait.until(() => expect(page.element().querySelector(".nol-markdown-editor-field")).toBeNull());
    expect(kept.endsWith(" More.")).toBe(true);
    const resets = page.context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.InstructionReset));
    expect(resets.map(t => InstructionKeyParams.fromJson(Required.of(t.parameters)).key)).toEqual([InstructionKey.Scratch]);
  });

  it("finds a text by its name, when it's sent or its words, marks the match and says when only the text matched", async () => {
    await page.openAsync();

    await page.searchAsync("folder");
    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-name")).toEqual(["Scratch folder"]));
    const marked = page.texts(".nol-teamrun-instruction-match");
    page.inputFrom(document.createElement("div"));
    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-name")).toEqual(["Scratch folder"]));
    await page.searchAsync("plan.");
    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-name")).toEqual(["Plan tool"]));
    const inText = page.texts(".nol-teamrun-instruction-in-text");
    await page.searchAsync("nothing like it");

    await Wait.until(() => expect(page.texts(".nol-teamrun-instructions-empty")).toEqual([Resources.instructionsEmpty]));
    expect(marked).toEqual(["folder", "folder"]);
    expect(inText).toEqual([Resources.instructionMatchesInText]);
  });

  it("shows the person's text beside the new default and keeps theirs, or takes the default", async () => {
    await page.openAsync();

    await userEvent.click(page.one(".nol-teamrun-instruction-changed"));
    await Wait.until(() => expect(page.texts(".nol-markdown-compare-title")).toEqual([Resources.instructionMineTitle, Resources.instructionNewDefaultTitle]));
    await userEvent.click(page.button(Resources.instructionKeepMineLabel));

    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-changed")).toEqual([]));
    expect(InstructionKeyParams.fromJson(Required.of(page.context.parametersOf(MethodName.InstructionKeep))).key).toBe(InstructionKey.Scratch);
    expect(page.texts(".nol-teamrun-instruction-status")[1]).toBe("Edited");
  });

  it("keeps both texts side by side with TeamRun's reason when it refuses to keep the person's text", async () => {
    await page.openAsync();
    page.context.refuse(MethodName.InstructionKeep, ErrorCode.InvalidParams, "The default changed again.");

    await userEvent.click(page.one(".nol-teamrun-instruction-changed"));
    await Wait.until(() => expect(page.texts(".nol-markdown-compare-title")).toEqual([Resources.instructionMineTitle, Resources.instructionNewDefaultTitle]));
    await userEvent.click(page.button(Resources.instructionKeepMineLabel));

    await Wait.until(() => expect(page.texts(".nol-teamrun-error-text")).toEqual(["The default changed again."]));
    expect(page.texts(".nol-markdown-compare-title")).toEqual([Resources.instructionMineTitle, Resources.instructionNewDefaultTitle]);
    expect(page.texts(".nol-teamrun-instruction-changed").length).toBe(1);
  });

  it("keeps the person's text with TeamRun's reason when it refuses a reset, until it's dismissed", async () => {
    await page.openAsync();
    page.context.refuse(MethodName.InstructionReset, ErrorCode.InvalidParams, "The text is being edited elsewhere.");

    await userEvent.click(page.button("Reset", page.row(InstructionKey.Scratch)));
    await Wait.until(() => expect(page.texts(".nol-teamrun-error-text")).toEqual(["The text is being edited elsewhere."]));
    const status = page.texts(".nol-teamrun-instruction-status")[1];
    await userEvent.click(page.one(".nol-teamrun-error .nol-teamrun-dismiss"));

    await Wait.until(() => expect(page.texts(".nol-teamrun-error-text")).toEqual([]));
    expect(status).toBe("Edited");
  });

  it("brings back one default or every default", async () => {
    await page.openAsync();
    await userEvent.click(page.button("Reset", page.row(InstructionKey.Scratch)));
    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-status")[1]).toBe("Default"));
    await userEvent.click(page.button("Edit", page.row(InstructionKey.Plan)));
    await userEvent.type(page.one<HTMLTextAreaElement>(".nol-markdown-editor-field"), " Now.");
    await userEvent.click(page.one(".nol-markdown-editor-save"));
    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-status")[0]).toBe("Edited"));

    await userEvent.click(page.one(".nol-teamrun-instructions-reset-all"));

    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-status")).toEqual(["Default", "Default", `${Resources.instructionLockGlyph} Locked`]));
    const resets = page.context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.InstructionReset));
    expect(resets.map(t => InstructionKeyParams.fromJson(Required.of(t.parameters)).key))
      .toEqual([InstructionKey.Scratch, null]);
    expect(page.one(".nol-teamrun-instructions-reset-all").hasAttribute("disabled")).toBe(true);
  });

  it("says why it couldn't read the texts and reads them again on Retry, and follows a change made elsewhere", async () => {
    page.unreadable = true;
    await page.openAsync();
    expect(page.texts(".nol-teamrun-read-failed .nol-teamrun-error-text")).toEqual(["The runtime is restarting."]);

    page.unreadable = false;
    await userEvent.click(page.one(".nol-teamrun-retry-read"));
    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-name").length).toBe(3));
    page.instructions = [new Instruction(InstructionKey.Plan, "Plan tool", "Every turn", "Keep a plan.", "Plan it.", "Keep a plan.", false, [])];
    page.context.emit(EventName.InstructionsChanged, null);

    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-status")).toEqual(["Edited"]));
  });
});
