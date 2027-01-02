/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  AcpAgentEntry,
  AcpAgentListing,
  AuthStatus,
  EventName,
  MethodName,
  Provider,
  ProviderCreateParams,
  ProviderKind,
  ProviderKindInstallation,
  ProviderKindInstallState,
  ProviderKindParams,
  ProviderTool
} from "@noldova/teamrun.protocol";
import { By } from "@angular/platform-browser";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { onTestFinished } from "vitest";
import { userEvent } from "vitest/browser";

import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { ProviderAddPart } from "../../../fixtures/provider-add-part.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ProviderAddComponent", () => {
  const command = "curl -fsSL https://x.ai/cli/install.sh | sh";
  const unzip = "Installing Antigravity needs unzip, which this computer does not have.";
  const oneAccount = "Codex keeps one account on this computer, and Work uses it.";
  const grok = new ProviderKind("grok", "Grok CLI", true, true);
  const antigravity = new ProviderKind("antigravity", "Antigravity", true, true);
  const droid = new ProviderKind("droid", "Droid", true, false);
  const singleCodex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, oneAccount);
  const served = new ProviderKind("local", "Local models", true, false, null, null, false, null, false, null, false, null, null, false, false, undefined, null,
    false, false, true, false, [], true);
  const notInstalled = new ProviderKindInstallation("claude", ProviderKindInstallState.NotInstalled);
  const unavailable = new ProviderKindInstallation("antigravity", ProviderKindInstallState.Unavailable, unzip, 0, 0, null, null, true, "unzip");
  let part: ProviderAddPart;

  afterEach(() => {
    part.release();
    AppearanceFixture.reset();
  });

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
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    const chosen = getComputedStyle(part.card("Claude Code"));
    const other = getComputedStyle(part.card("Codex"));

    expect([part.nameField.value, part.text(".nol-teamrun-shown-as"), chosen.borderTopColor === other.borderTopColor, chosen.boxShadow === other.boxShadow])
      .toEqual([Resources.nextProviderName([]), Resources.formatShownAs(Resources.nextProviderName([]), "Claude Code"), false, false]);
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
    part.rename("Laptop");

    part.save.click();
    await Wait.until(() => expect(part.closed).toBe(1));

    expect(ProviderCreateParams.fromJson(part.context.parametersOf(MethodName.ProviderCreate)))
      .toMatchObject({ kind: "codex", label: "Laptop", profileDir: "D:\\mine" });
  });

  it("gives Claude Code and Codex a server address hint of their own, which says their sign-in is used without an address", async () => {
    const servedClaude = new ProviderKind("claude", "Claude Code", true, false, null, null, false, null, false, null, false, null, null, false, false,
      undefined, null, false, true, true, false, [], true);
    const servedCodex = new ProviderKind("codex", "Codex", true, true, null, null, false, null, false, null, true, null, null, false, false, undefined, null,
      false, true, true, true, [], true);
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [servedCodex.toJson(), servedClaude.toJson()]));

    part.useServer.click();
    part.card("Claude Code").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-server-address-hint")).toBe(Resources.serverAddressHints.get("claude")));
    part.card("Codex").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-server-address-hint")).toBe("A model server without a key that speaks OpenAI's Responses API, such as "
      + "Ollama or LM Studio. Leave it empty to use your Codex sign-in."));
  });

  it("brings a chosen card's form into view with the focus in its name, also for the card already chosen, where the panel starts below the visible part", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), served.toJson()]));
    const root = part.root;
    root.style.display = "block";
    root.style.boxSizing = "border-box";
    root.style.blockSize = "20rem";
    root.style.overflowY = "auto";
    root.style.paddingBlockStart = "20rem";
    const shown = (selector: string): boolean => {
      const [box, view] = [part.box(selector), root.getBoundingClientRect()];
      return box.top >= view.top - 1 && box.bottom <= view.bottom + 1;
    };
    const parts = (): boolean[] => [shown(".nol-teamrun-add-name"), shown(".nol-teamrun-add-save")];

    for (const name of ["Local models", "Codex", "Codex"]) {
      root.scrollTop = 0;
      part.card(name).focus({ preventScroll: true });
      expect(parts()).toEqual([false, false]);
      part.card(name).click();
      await Wait.until(() => expect(document.activeElement).toBe(part.nameField));
      expect([part.pressed, parts()]).toEqual([[name], [true, true]]);
    }
  });

  it("asks for a server address of Codex only after Use your own server, beside Use an existing folder, puts the focus in it, and keeps it once it's empty again", async () => {
    const codex = new ProviderKind("codex", "Codex", true, true, null, null, false, null, false, null, true, null, null, false, false, undefined, null,
      false, true, true, true, [], true);
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [codex.toJson(), served.toJson()]));
    const shown = (): boolean[] => [".nol-teamrun-use-server", ".nol-teamrun-add-server-address", ".nol-teamrun-add-server-address-hint"]
      .map(t => !Object.isNull(part.root.querySelector(t)));
    const [folder, server] = [part.one(".nol-teamrun-use-folder"), part.useServer].map(t => t.getBoundingClientRect());

    expect([shown(), part.text(".nol-teamrun-use-server")]).toEqual([[true, false, false], "Use your own server"]);
    expect([server?.top, (server?.left ?? 0) >= (folder?.right ?? 0)]).toEqual([folder?.top, true]);
    const [note, label] = [".nol-teamrun-add-folder-text", ".nol-teamrun-use-folder .nol-button-label"].map(t => part.one(t).getBoundingClientRect());
    expect(Math.abs((label?.left ?? 0) - (note?.left ?? 0))).toBeLessThanOrEqual(1);
    const root = part.root;
    root.style.display = "block";
    root.style.height = `${(server?.bottom ?? 0) - root.getBoundingClientRect().top}px`;
    root.style.overflow = "auto";
    part.useServer.click();
    await Wait.until(() => expect(document.activeElement).toBe(part.addressField));
    const view = root.getBoundingClientRect();
    expect(part.one(".nol-teamrun-add-foot").getBoundingClientRect().bottom).toBeLessThanOrEqual(view.bottom + 1);
    expect(part.addressField.getBoundingClientRect().top).toBeGreaterThanOrEqual(view.top - 1);
    expect(shown()).toEqual([false, true, true]);

    part.typeAddress("http://127.0.0.1:11434");
    part.typeAddress("");
    await Wait.until(() => expect(part.addressField.value).toBe(""));
    expect(shown()).toEqual([false, true, true]);
  });

  it("keeps an address typed for Local models in view after a change to Codex", async () => {
    const codex = new ProviderKind("codex", "Codex", true, true, null, null, false, null, false, null, true, null, null, false, false, undefined, null,
      false, true, true, true, [], true);
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [codex.toJson(), served.toJson()]));
    part.card("Local models").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Local models"]));
    expect(part.root.querySelector(".nol-teamrun-use-server")).toBeNull();
    part.typeAddress("http://127.0.0.1:11434");

    part.card("Codex").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Codex"]));
    expect(part.addressField.value).toBe("http://127.0.0.1:11434");
  });

  it("asks a type that takes a server address for one, refuses a non-address, warns of an unencrypted one, and adds with it from Enter", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), served.toJson()]));
    expect(part.root.querySelector(".nol-teamrun-add-server-address")).toBeNull();
    expect(["Codex", "Local models"].map(t => PartReads.text(part.card(t), ".nol-teamrun-kind-card-note"))).toEqual(["Installed", "On your computer or your own server"]);

    part.card("Local models").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Local models"]));
    const address = part.addressField;
    expect([address.getAttribute("aria-label"), address.placeholder, address.getAttribute("aria-describedby"),
      part.text(".nol-teamrun-add-server-address-hint")])
      .toEqual([Resources.serverAddressLabel, Resources.serverAddressPlaceholder, "nol-teamrun-add-server-address-hint", Resources.serverAddressHint]);
    part.fixture.debugElement.query(By.css(".nol-teamrun-add-server-address")).triggerEventHandler("input", { target: document.createElement("div") });
    expect(address.value).toBe("");

    part.typeAddress("127.0.0.1:11434");
    await Wait.until(() => expect(part.text(".nol-teamrun-add-server-address-message")).toBe(Resources.serverAddressRefusal));
    expect([address.getAttribute("aria-invalid"), part.save.disabled, part.one(".nol-teamrun-add-server-address-message").getAttribute("role")])
      .toEqual(["true", true, "alert"]);

    part.typeAddress("http://192.168.1.20:11434");
    await Wait.until(() => expect(part.text(".nol-teamrun-add-server-address-message")).toBe(Resources.unencryptedServerWarning));
    const warning = part.one(".nol-teamrun-add-server-address-message");
    expect([address.getAttribute("aria-invalid"), part.save.disabled, warning.classList.contains("nol-field-message-warning"), warning.getAttribute("role")])
      .toEqual([null, false, true, null]);
    expect(PartReads.text(part.card("Local models"), ".nol-teamrun-kind-card-note")).toBe("On your computer or your own server");

    part.typeAddress(" http://127.0.0.1:11434/v1 ");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-server-address-message")).toBeNull());
    part.rename("Ollama");
    part.press("Enter", address);
    await Wait.until(() => expect(part.closed).toBe(1));

    expect(ProviderCreateParams.fromJson(part.context.parametersOf(MethodName.ProviderCreate))).toMatchObject({ kind: "local", label: "Ollama",
      serverAddress: "http://127.0.0.1:11434/v1" });
  });

  it("adds a type that takes a server address with none when its field is left blank", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), served.toJson()]));
    part.card("Local models").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Local models"]));
    part.typeAddress("  ");
    part.rename("This PC");

    part.save.click();
    await Wait.until(() => expect(part.closed).toBe(1));

    expect(ProviderCreateParams.fromJson(part.context.parametersOf(MethodName.ProviderCreate))).toMatchObject({ kind: "local", serverAddress: null });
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
    part.press("Escape");

    expect(part.closed).toBe(2);
  });

  it("adds from Enter in the name field", async () => {
    part = await ProviderAddPart.createAsync();
    part.rename("Laptop");

    part.press("Enter");
    await Wait.until(() => expect(part.closed).toBe(1));

    expect(part.created).toEqual([["codex", "Laptop", null]]);
  });

  it("holds Add, and Enter in the name field, for a name that makes no folder name until an existing folder is chosen, and for a blank name always", async () => {
    part = await ProviderAddPart.createAsync("D:\\mine");

    part.rename("...");
    await Wait.until(() => expect(part.save.disabled).toBe(true));
    part.press("Enter");

    expect(part.created).toEqual([]);
    part.one(".nol-teamrun-use-folder").click();
    await Wait.until(() => expect(part.save.disabled).toBe(false));

    part.rename("  ");
    await Wait.until(() => expect(part.save.disabled).toBe(true));
    expect(part.text(".nol-teamrun-shown-as")).toBe("");
    part.rename("...");
    await Wait.until(() => expect(part.save.disabled).toBe(false));
    part.press("Enter");
    await Wait.until(() => expect(part.closed).toBe(1));

    expect(part.created).toEqual([["codex", "...", "D:\\mine"]]);
  });

  it("labels Add as Add and sign in for a type that signs in, in a new folder only", async () => {
    part = await ProviderAddPart.createAsync("D:\\mine", t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(),
      grok.toJson()]));

    part.card("Grok CLI").click();
    await Wait.until(() => expect(part.save.textContent?.trim()).toBe(Resources.addAndSignInLabel));
    part.one(".nol-teamrun-use-folder").click();
    await Wait.until(() => expect(part.save.textContent?.trim()).toBe(Resources.addOnlyLabel));
  });

  it("labels Add as Add for a server address, which it only checks, and as Add and sign in again once the address is gone", async () => {
    const servedCodex = new ProviderKind("codex", "Codex", true, true, null, null, false, null, false, null, true, null, null, false, false, undefined, null,
      false, true, true, true, [], true);
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [servedCodex.toJson()]));
    await Wait.until(() => expect(part.save.textContent?.trim()).toBe(Resources.addAndSignInLabel));
    part.useServer.click();
    await Wait.until(() => expect(part.root.querySelector("input.nol-teamrun-add-server-address")).not.toBeNull());

    part.typeAddress("http://127.0.0.1:11434/v1");
    await Wait.until(() => expect(part.save.textContent?.trim()).toBe(Resources.addOnlyLabel));
    part.typeAddress("  ");
    await Wait.until(() => expect(part.save.textContent?.trim()).toBe(Resources.addAndSignInLabel));
  });

  it("shows a type that holds one account, already taken, as an off card with its reason and a muted name, and chooses the next free type", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [singleCodex.toJson(), SampleData.claude.toJson()]));
    const taken = part.card("Codex");

    expect([part.pressed, taken.disabled, PartReads.text(taken, ".nol-teamrun-kind-card-note"), getComputedStyle(taken).cursor])
      .toEqual([["Claude Code"], true, oneAccount, "default"]);
    for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const [takenName, freeName] = [taken, part.card("Claude Code")].map(u => getComputedStyle(PartReads.one(u, ".nol-teamrun-kind-card-name")).color);
      expect([mode, takenName === freeName]).toEqual([mode, false]);
    }
  });

  it("ignores Escape while it saves and closes once the add ends", async () => {
    const created = new DeferredResponse();
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderCreate, () => created.promise));

    part.save.click();
    await Wait.until(() => expect(part.button(".nol-teamrun-add-cancel").disabled).toBe(true));
    part.press("Escape", part.one(".nol-teamrun-add-panel"));

    expect([part.closed, part.save.disabled, part.nameField.disabled]).toEqual([0, true, true]);
    created.resolve(new Provider("a9", "codex", "Personal", "D:\\profiles\\new", AuthStatus.Unknown, null, null, null, null, SampleData.timestamp).toJson());
    await Wait.until(() => expect(part.closed).toBe(1));
  });

  it("installs a type TeamRun installs before adding it, holding the form and Add meanwhile, then adds it once installed", async () => {
    const install = new DeferredResponse();
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindInstallationList, () => [notInstalled.toJson()])
      .answer(MethodName.ProviderKindInstall, () => install.promise));
    part.card("Claude Code").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Claude Code"]));
    const name = part.nameField.value;

    expect(PartReads.text(part.card("Claude Code"), ".nol-teamrun-kind-card-note")).toBe(Resources.kindOwnInstallNote);
    part.save.click();
    await Wait.until(() => expect([part.context.count(MethodName.ProviderKindInstall), part.save.disabled]).toEqual([1, true]));

    expect(ProviderKindParams.fromJson(part.context.parametersOf(MethodName.ProviderKindInstall)).kind).toBe("claude");
    expect([part.nameField.disabled, part.card("Codex").disabled, part.button(".nol-teamrun-use-folder").disabled, part.created])
      .toEqual([true, true, true, []]);
    expect(part.box(".nol-teamrun-add-busy").right).toBeLessThanOrEqual(part.save.getBoundingClientRect().left);
    install.resolve(new ProviderKindInstallation("claude", ProviderKindInstallState.Installed, null, 0, 0, "2.1.0").toJson());
    await Wait.until(() => expect(part.closed).toBe(1));

    expect(part.created).toEqual([["claude", name, null]]);
  });

  it("shows why an install ended without installing under the form, adds nothing and offers Add again", async () => {
    const reason = "The download stopped: the connection closed.";
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindInstallationList, () => [notInstalled.toJson()])
      .answer(MethodName.ProviderKindInstall, () => new ProviderKindInstallation("claude", ProviderKindInstallState.NotInstalled, reason).toJson()));
    part.card("Claude Code").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Claude Code"]));

    part.save.click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-error")).toBe(reason));

    expect([part.closed, part.created, part.save.disabled]).toEqual([0, [], false]);
  });

  it("says why a type can't be installed, with Try again at the row's end and Add off, shows a failed try's error, and none when it fails for that same reason",
    async () => {
      const retry = new DeferredResponse();
      part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(),
        antigravity.toJson()])
        .answer(MethodName.ProviderKindInstallationList, () => [unavailable.toJson()])
        .fail(MethodName.ProviderKindInstall, "The download stopped."));
      const note = PartReads.one(part.card("Antigravity"), ".nol-teamrun-kind-card-note");

      expect(note.textContent?.trim()).toBe(Resources.formatKindUnavailableNote("unzip"));
      for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
        AppearanceFixture.apply(DefaultTheme.theme, mode);
        expect([mode, getComputedStyle(note).color === getComputedStyle(PartReads.one(part.card("Codex"), ".nol-teamrun-kind-card-note")).color])
          .toEqual([mode, false]);
      }
      part.card("Antigravity").click();
      await Wait.until(() => expect(part.text(".nol-teamrun-add-step[role=alert] .nol-teamrun-add-step-text")).toBe(Resources.formatUnavailableStep(unzip)));
      const [panel, text, again] = [part.box(".nol-teamrun-add-panel"), part.box(".nol-teamrun-add-unavailable"), part.box(".nol-teamrun-add-try-again")];

      expect([part.save.disabled, text.right <= again.left, again.right <= panel.right]).toEqual([true, true, true]);
      part.button(".nol-teamrun-add-try-again").click();
      await Wait.until(() => expect(part.text(".nol-teamrun-add-error")).toBe("The download stopped."));

      expect(ProviderKindParams.fromJson(part.context.parametersOf(MethodName.ProviderKindInstall)).kind).toBe("antigravity");
      part.context.answer(MethodName.ProviderKindInstall, () => retry.promise);
      part.button(".nol-teamrun-add-try-again").click();
      await Wait.until(() => expect([part.button(".nol-teamrun-add-try-again").disabled, part.root.querySelector(".nol-teamrun-add-error")]).toEqual([true, null]));
      retry.reject(new Error(unzip));
      await Wait.until(() => expect(part.button(".nol-teamrun-add-try-again").disabled).toBe(false));

      expect([part.context.count(MethodName.ProviderKindInstall), part.root.querySelector(".nol-teamrun-add-error"), part.created]).toEqual([2, null, []]);
    });

  it("stops a running install from its Cancel beside the progress bar, keeps Add off meanwhile, and shows a refused stop's error", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindInstallationList, () =>
      [new ProviderKindInstallation("claude", ProviderKindInstallState.Installing, null, 0, 1000).toJson()])
      .answer(MethodName.ProviderKindInstallCancel, () => null));

    expect(PartReads.text(part.card("Claude Code"), ".nol-teamrun-kind-card-note")).toBe(Resources.kindInstallingNote);
    part.card("Claude Code").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-cancel-install")).not.toBeNull());
    const [panel, bar, cancel] = [part.box(".nol-teamrun-add-panel"), part.box(".nol-teamrun-add-bar"), part.box(".nol-teamrun-add-cancel-install")];

    expect([part.save.disabled, bar.right <= cancel.left, cancel.right <= panel.right]).toEqual([true, true, true]);
    part.button(".nol-teamrun-add-cancel-install").click();
    await Wait.until(() => expect(part.context.count(MethodName.ProviderKindInstallCancel)).toBe(1));

    expect([ProviderKindParams.fromJson(part.context.parametersOf(MethodName.ProviderKindInstallCancel)).kind, part.root.querySelector(".nol-teamrun-add-error")])
      .toEqual(["claude", null]);
    part.context.fail(MethodName.ProviderKindInstallCancel, "The install can't be stopped now.");
    part.button(".nol-teamrun-add-cancel-install").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-error")).toBe("The install can't be stopped now."));
    part.context.answer(MethodName.ProviderKindInstallCancel, () => null);
    part.button(".nol-teamrun-add-cancel-install").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-error")).toBeNull());
  });

  it("says what to run for a type the user installs, shows a failed look's error, and looks for it again from Try again with no terminal", async () => {
    let found = false;
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), grok.toJson()])
      .answer(MethodName.ProviderToolList, () => [new ProviderTool("grok", found, found ? "1.2.0" : null, command).toJson()]));

    expect(PartReads.text(part.card("Grok CLI"), ".nol-teamrun-kind-card-note")).toBe(Resources.kindToolInstallNote);
    part.card("Grok CLI").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-step code")).toBe(command));

    expect(part.box(".nol-teamrun-add-look-again").right).toBeLessThanOrEqual(part.box(".nol-teamrun-add-panel").right);
    part.context.fail(MethodName.ProviderToolList, "The tools can't be read.");
    part.button(".nol-teamrun-add-look-again").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-error")).toBe("The tools can't be read."));

    found = true;
    part.context.answer(MethodName.ProviderToolList, () => [new ProviderTool("grok", found, found ? "1.2.0" : null, command).toJson()]);
    part.button(".nol-teamrun-add-look-again").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-step")).toBeNull());

    expect([PartReads.text(part.card("Grok CLI"), ".nol-teamrun-kind-card-note"), part.root.querySelector(".nol-teamrun-add-error"), part.terminals.launches.length])
      .toEqual([Resources.formatKindInstalledNote("1.2.0"), null, 0]);
  });

  it("runs a type's install command from Add in a terminal below the panel, holds Add meanwhile, and adds the provider once the tool is found", async () => {
    let found = false;
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), grok.toJson()])
      .answer(MethodName.ProviderToolList, () => [new ProviderTool("grok", found, found ? "1.2.0" : null, command).toJson()]));
    part.card("Grok CLI").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Grok CLI"]));
    const name = part.nameField.value;

    part.save.click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-terminal .nol-teamrun-fake-terminal")).not.toBeNull());

    expect([part.terminals.launches[0]?.request.command, part.terminals.launches[0]?.request.opensTab]).toEqual([command, false]);
    expect([part.save.disabled, part.nameField.disabled, part.card("Codex").disabled, part.created]).toEqual([true, true, true, []]);
    expect(part.box(".nol-teamrun-add-terminal").top).toBeGreaterThanOrEqual(part.box(".nol-teamrun-add-panel").bottom);
    found = true;
    part.terminals.endCommand(0, 0);
    await Wait.until(() => expect(part.closed).toBe(1));

    expect(part.created).toEqual([["grok", name, null]]);
  });

  it("says in the form that a type's install command ended without installing it, keeps its terminal, and offers Add again with nothing added", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), grok.toJson()])
      .answer(MethodName.ProviderToolList, () => [new ProviderTool("grok", false, null, command).toJson()]));
    part.card("Grok CLI").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Grok CLI"]));
    part.save.click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-terminal .nol-teamrun-fake-terminal")).toBe("terminal-1"));

    part.terminals.endCommand(0, 1);
    await Wait.until(() => expect(part.text(".nol-teamrun-add-error")).toBe(Resources.formatToolInstallFailed("Grok CLI")));

    expect([part.save.disabled, part.text(".nol-teamrun-add-terminal .nol-teamrun-fake-terminal"), part.created, part.closed])
      .toEqual([false, "terminal-1", [], 0]);
  });

  it("offers Add again with no error and nothing added when a type's install terminal closes before its tool is found", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), grok.toJson()])
      .answer(MethodName.ProviderToolList, () => [new ProviderTool("grok", false, null, command).toJson()]));
    part.card("Grok CLI").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Grok CLI"]));
    part.save.click();
    await Wait.until(() => expect([part.text(".nol-teamrun-add-terminal .nol-teamrun-fake-terminal"), part.save.disabled]).toEqual(["terminal-1", true]));

    part.terminals.end(0);
    await Wait.until(() => expect(part.save.disabled).toBe(false));

    expect([part.root.querySelector(".nol-teamrun-add-error"), part.root.querySelector(".nol-teamrun-add-terminal"), part.created, part.closed])
      .toEqual([null, null, [], 0]);
  });

  it("hides the install terminal from its × and shows it again below the panel from Show terminal", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), grok.toJson()])
      .answer(MethodName.ProviderToolList, () => [new ProviderTool("grok", false, null, command).toJson()]));
    part.card("Grok CLI").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Grok CLI"]));
    part.save.click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-terminal .nol-teamrun-close-terminal")).not.toBeNull());

    expect(part.root.querySelector(".nol-teamrun-add-show-terminal")).toBeNull();
    part.button(".nol-teamrun-add-terminal .nol-teamrun-close-terminal").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-terminal")).toBeNull());

    expect(part.box(".nol-teamrun-add-show-terminal").right).toBeLessThanOrEqual(part.box(".nol-teamrun-add-look-again").left);
    part.button(".nol-teamrun-add-show-terminal").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-terminal .nol-teamrun-fake-terminal")).toBe("terminal-1"));

    expect([part.root.querySelector(".nol-teamrun-add-show-terminal"), part.box(".nol-teamrun-add-terminal").top >= part.box(".nol-teamrun-add-panel").bottom])
      .toEqual([null, true]);
  });

  it("chooses an ACP agent added from the registry once its dialog closes", async () => {
    const kinds: ProviderKind[] = [SampleData.codex, SampleData.claude];
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => kinds.map(u => u.toJson()))
      .answer(MethodName.AcpAgentList, () => new AcpAgentListing([new AcpAgentEntry(droid.id, droid.displayName, "1.1.0", "Works through your tasks", null, null, false,
        false)], [], null, SampleData.timestamp).toJson())
      .answer(MethodName.AcpAgentIcon, () => null)
      .answer(MethodName.AcpAgentAdd, () => {
        kinds.push(droid);
        return null;
      })
      .answer(MethodName.ProviderKindInstall, () => new ProviderKindInstallation(droid.id, ProviderKindInstallState.Installing, null, 0, 100).toJson()));

    part.card(Resources.acpCardName).click();
    await Wait.until(() => expect(document.querySelector(`.nol-teamrun-acp-agent[data-agent="${droid.id}"] .nol-teamrun-acp-add`)).not.toBeNull());
    PartReads.buttonOf(document.querySelector(`.nol-teamrun-acp-agent[data-agent="${droid.id}"] .nol-teamrun-acp-add`)).click();
    await Wait.until(() => expect(part.root.querySelector(`.nol-teamrun-kind-card[data-kind="${droid.id}"]`)).not.toBeNull());

    expect(part.pressed).toEqual(["Codex"]);
    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect(part.pressed).toEqual(["Droid"]));
    expect(document.querySelector("nol-teamrun-acp-agents-dialog")).toBeNull();
  });

  it("moves the focus into the form from the ACP card, where the closed dialog gives it back, once the add ends", async () => {
    const adding = new DeferredResponse();
    part = await ProviderAddPart.createForAgentAsync(droid, adding);
    await part.startAddingAsync(droid);
    expect(document.activeElement).toBe(part.card(Resources.acpCardName));

    await part.finishAddingAsync(droid, adding);

    expect(document.activeElement).toBe(part.nameField);
  });

  it("moves the focus into the form from the page's body once an add ends after its dialog closed", async () => {
    const adding = new DeferredResponse();
    part = await ProviderAddPart.createForAgentAsync(droid, adding);
    await part.startAddingAsync(droid);
    part.card(Resources.acpCardName).blur();
    expect(document.activeElement).toBe(document.body);

    await part.finishAddingAsync(droid, adding);

    expect(document.activeElement).toBe(part.nameField);
  });

  it("leaves the focus in a field outside the panel when an add ends after its dialog closed", async () => {
    const adding = new DeferredResponse();
    const outside = document.createElement("input");
    document.body.append(outside);
    onTestFinished(() => outside.remove());
    part = await ProviderAddPart.createForAgentAsync(droid, adding);
    await part.startAddingAsync(droid);
    outside.focus();

    await part.finishAddingAsync(droid, adding);

    expect(document.activeElement).toBe(outside);
  });

  it("keeps the chosen type when the ACP registry's dialog closes with no agent added", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.AcpAgentList, () => new AcpAgentListing([], [], null, SampleData.timestamp).toJson()));
    part.card("Claude Code").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Claude Code"]));

    part.card(Resources.acpCardName).click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-acp-agents-dialog")).not.toBeNull());
    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect(document.querySelector("nol-teamrun-acp-agents-dialog")).toBeNull());

    expect([part.pressed, part.context.count(MethodName.AcpAgentList) > 0]).toEqual([["Claude Code"], true]);
  });

  it("tells which type is chosen when it opens and on each choice", async () => {
    part = await ProviderAddPart.createAsync();
    await Wait.until(() => expect(part.chosenKinds).toEqual(["codex"]));

    part.card("Claude Code").click();
    await Wait.until(() => expect(part.chosenKinds).toEqual(["codex", "claude"]));
  });

  it("notes each card's state: installed with its own copy's or its tool's version, or not installed with no command to run", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), grok.toJson()])
      .answer(MethodName.ProviderKindInstallationList, () => [new ProviderKindInstallation("claude", ProviderKindInstallState.Installed, null, 0, 0, "2.1.0").toJson()])
      .answer(MethodName.ProviderToolList, () => [new ProviderTool("codex", true, "0.9.0", null).toJson(), new ProviderTool("grok", false, null, null).toJson()]));

    expect(["Codex", "Claude Code", "Grok CLI"].map(t => PartReads.text(part.card(t), ".nol-teamrun-kind-card-note")))
      .toEqual([Resources.formatKindInstalledNote("0.9.0"), Resources.formatKindInstalledNote("2.1.0"), Resources.kindMissingNote]);
    part.card("Grok CLI").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Grok CLI"]));

    expect(part.root.querySelector(".nol-teamrun-add-step")).toBeNull();
  });

  it("chooses the ACP card when every type is taken, with no shown name and Add off", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [singleCodex.toJson()]));

    part.press("Enter");

    expect([part.pressed, part.text(".nol-teamrun-shown-as"), part.save.disabled, part.created]).toEqual([[Resources.acpCardName], "", true, []]);
  });

  it("shows an install's progress with its share done, and leaves the bar without a share, and Cancel out, where the install can't say or be stopped", async () => {
    const running = new ProviderKindInstallation("claude", ProviderKindInstallState.Installing, null, 250, 1000);
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindInstallationList, () => [running.toJson()]));
    part.card("Claude Code").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-bar")).not.toBeNull());
    const shown = [part.text(".nol-teamrun-add-progress-text"), part.one(".nol-teamrun-add-bar").getAttribute("aria-valuenow"), part.box(".nol-teamrun-add-bar").width > 0];

    part.context.emit(EventName.ProviderKindInstallationChanged, new ProviderKindInstallation("claude", ProviderKindInstallState.Installing, null, 500, 1000, null, null, false)
      .toJson());
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-cancel-install")).toBeNull());
    const fixed = part.one(".nol-teamrun-add-bar").getAttribute("aria-valuenow");
    part.context.emit(EventName.ProviderKindInstallationChanged, new ProviderKindInstallation("claude", ProviderKindInstallState.Installing).toJson());
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-cancel-install")).not.toBeNull());

    expect([shown, fixed, part.one(".nol-teamrun-add-bar").getAttribute("aria-valuenow")])
      .toEqual([[Resources.formatAddInstalling("Claude Code", running), "0.25", true], null, null]);
  });

  it("installs a type TeamRun installs itself even when its tool names a command to run", async () => {
    const installed = new ProviderKindInstallation("claude", ProviderKindInstallState.Installed, null, 0, 0, "2.1.0");
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindInstallationList, () => [notInstalled.toJson()])
      .answer(MethodName.ProviderToolList, () => [new ProviderTool("claude", false, null, "npm install -g claude").toJson()])
      .answer(MethodName.ProviderKindInstall, () => installed.toJson()));
    part.card("Claude Code").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Claude Code"]));
    const step = part.root.querySelector(".nol-teamrun-add-step");

    part.save.click();
    await Wait.until(() => expect(part.closed).toBe(1));

    expect([step, part.context.count(MethodName.ProviderKindInstall), part.terminals.launches.length, part.created.length]).toEqual([null, 1, 0, 1]);
  });

  it("keeps a failed install's error for a type TeamRun installs", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindInstallationList, () => [notInstalled.toJson()])
      .fail(MethodName.ProviderKindInstall, "The download stopped."));
    part.card("Claude Code").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Claude Code"]));

    part.save.click();
    await Wait.until(() => expect([part.text(".nol-teamrun-add-error"), part.nameField.disabled, part.context.count(MethodName.ProviderKindInstall)])
      .toEqual(["The download stopped.", false, 1]));

    expect([part.created, part.closed]).toEqual([[], 0]);
  });

  it("adds nothing once it is closed while its type installs", async () => {
    const install = new DeferredResponse();
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindInstallationList, () => [notInstalled.toJson()])
      .answer(MethodName.ProviderKindInstall, () => install.promise));
    part.card("Claude Code").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Claude Code"]));
    part.save.click();
    await Wait.until(() => expect(part.context.count(MethodName.ProviderKindInstall)).toBe(1));

    part.one(".nol-teamrun-add-cancel").click();
    install.resolve(new ProviderKindInstallation("claude", ProviderKindInstallState.Installed, null, 0, 0, "2.1.0").toJson());
    await Wait.until(() => expect([part.store.installations().get("claude")?.state, part.nameField.disabled]).toEqual([ProviderKindInstallState.Installed, false]));

    expect([part.closed, part.created]).toEqual([1, []]);
  });

  it("adds nothing once it is removed while its type installs", async () => {
    const install = new DeferredResponse();
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindInstallationList, () => [notInstalled.toJson()])
      .answer(MethodName.ProviderKindInstall, () => install.promise));
    part.card("Claude Code").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Claude Code"]));
    part.save.click();
    await Wait.until(() => expect(part.context.count(MethodName.ProviderKindInstall)).toBe(1));

    part.fixture.destroy();
    install.resolve(new ProviderKindInstallation("claude", ProviderKindInstallState.Installed, null, 0, 0, "2.1.0").toJson());
    await Wait.until(() => expect(part.store.installations().get("claude")?.state).toBe(ProviderKindInstallState.Installed));

    expect([part.closed, part.created]).toEqual([0, []]);
  });

  it("chooses, when it opens again, the type whose install terminal still runs", async () => {
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), grok.toJson()])
      .answer(MethodName.ProviderToolList, () => [new ProviderTool("grok", false, null, command).toJson()]));
    part.card("Grok CLI").click();
    await Wait.until(() => expect(part.pressed).toEqual(["Grok CLI"]));
    part.save.click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-terminal")).not.toBeNull());
    part.one(".nol-teamrun-add-cancel").click();

    part = await part.reopenAsync();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-terminal .nol-teamrun-fake-terminal")).not.toBeNull());

    expect([part.pressed, part.box(".nol-teamrun-add-terminal").top >= part.box(".nol-teamrun-add-panel").bottom]).toEqual([["Grok CLI"], true]);
  });

  it("holds Try again while it looks for a type's tool again", async () => {
    const tools = new DeferredResponse();
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), grok.toJson()])
      .answer(MethodName.ProviderToolList, () => [new ProviderTool("grok", false, null, command).toJson()]));
    part.card("Grok CLI").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-look-again")).not.toBeNull());
    const free = part.button(".nol-teamrun-add-look-again").disabled;

    part.context.answer(MethodName.ProviderToolList, () => tools.promise);
    part.button(".nol-teamrun-add-look-again").click();
    await Wait.until(() => expect(part.button(".nol-teamrun-add-look-again").disabled).toBe(true));
    tools.resolve([new ProviderTool("grok", false, null, command).toJson()]);
    await Wait.until(() => expect(part.button(".nol-teamrun-add-look-again").disabled).toBe(false));

    expect(free).toBe(false);
  });

  it("keeps a chosen folder when a later folder choice is dropped", async () => {
    part = await ProviderAddPart.createAsync("D:\\mine");
    part.one(".nol-teamrun-use-folder").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-folder-text")).toBe(Resources.formatExistingFolderNote("D:\\mine")));

    part.nextFolder = null;
    part.one(".nol-teamrun-use-folder").click();
    const dropped = await part.folderChoice;
    await part.fixture.whenStable();

    expect([dropped, part.text(".nol-teamrun-add-folder-text")]).toEqual([null, Resources.formatExistingFolderNote("D:\\mine")]);
  });

  it("clears a failed add's error when another type is chosen and when Add is pressed again", async () => {
    const created = new DeferredResponse();
    part = await ProviderAddPart.createAsync(null, t => t.fail(MethodName.ProviderCreate, "Folder taken"));
    part.save.click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-error")).toBe("Folder taken"));

    part.card("Claude Code").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-error")).toBeNull());
    part.save.click();
    await Wait.until(() => expect(part.text(".nol-teamrun-add-error")).toBe("Folder taken"));
    part.context.answer(MethodName.ProviderCreate, () => created.promise);
    part.save.click();
    await Wait.until(() => expect([part.root.querySelector(".nol-teamrun-add-error"), part.save.disabled]).toEqual([null, true]));
    created.resolve(new Provider("a9", "claude", "Work", "D:\\profiles\\new", AuthStatus.Unknown, null, null, null, null, SampleData.timestamp).toJson());
    await Wait.until(() => expect(part.closed).toBe(1));
  });

  it("holds Add and Try again while another action runs and lets them go once it ends", async () => {
    const forgot = new DeferredResponse();
    part = await ProviderAddPart.createAsync(null, t => t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), antigravity.toJson()])
      .answer(MethodName.ProviderKindInstallationList, () => [unavailable.toJson()])
      .answer(MethodName.ProjectForget, () => forgot.promise));
    const free = part.save.disabled;

    const forgetting = part.store.forgetProject("p-gone");
    await Wait.until(() => expect(part.save.disabled).toBe(true));
    part.card("Antigravity").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-add-try-again")).not.toBeNull());
    const held = part.button(".nol-teamrun-add-try-again").disabled;
    forgot.resolve(null);
    await forgetting;
    await Wait.until(() => expect(part.button(".nol-teamrun-add-try-again").disabled).toBe(false));
    part.card("Codex").click();
    await Wait.until(() => expect(part.save.disabled).toBe(false));

    expect([free, held]).toEqual([false, true]);
  });
});
