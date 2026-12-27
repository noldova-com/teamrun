/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, ChatMemberSettings, Provider, ProviderMode, ProviderModel, ProviderSpeed, TeammateChatSettings } from "@noldova/teamrun.protocol";

import { ChatOwnChoices } from "../../../src/app/models/chat-own-choices";
import { ModelCatalog } from "../../../src/app/models/model-catalog";
import { Resources } from "../../../src/resources";

describe("ChatOwnChoices", () => {
  const speeds = [new ProviderSpeed("standard", "Standard"), new ProviderSpeed("fast", "Fast"), new ProviderSpeed("turbo")];
  const catalog = new ModelCatalog([
    new ProviderModel("large", "Large 5", "", ["medium", "high"], true, "large-5", true, "medium", {}, speeds, "standard"),
    new ProviderModel("small", "Small 5", "", ["low", "high"], false, "small-5", true, "low", {}, speeds)
  ], 1, false, true, false, null, false, [new ProviderMode("ask", "Ask", "Asks."), new ProviderMode("bypass", "Bypass permissions", "Never asks.")], "ask");
  const chat = (title: string, mode: string | null, settings: ChatMemberSettings | null = null): TeammateChatSettings => new TeammateChatSettings(title, title, mode, settings);
  const choices = (own: ChatMemberSettings, ...chats: readonly TeammateChatSettings[]): ChatOwnChoices => new ChatOwnChoices(chats, catalog, own);
  const notes = (own: ChatMemberSettings, chosen: ChatMemberSettings): readonly (readonly string[])[] => {
    const read = choices(own, chat("Docs", null, chosen));
    return [read.modelNotes(), read.effortNotes(), read.speedNotes(), read.modeNotes(null)];
  };
  const note = (choice: string): string => Resources.formatChatOwnChoice("Docs", choice);
  const own = new ChatMemberSettings("large", null);

  it("names each chat whose mode differs from the teammate's, with the provider's default standing for no mode, and none whose mode is no longer listed", () => {
    const read = choices(own, chat("Login", "bypass"), chat("Docs", "ask"), chat("Old", "gone"), chat("Plain", null));

    expect(read.modeNotes(null)).toEqual([Resources.formatChatOwnChoice("Login", "Bypass permissions")]);
    expect(read.modeNotes("bypass")).toEqual([Resources.formatChatOwnChoice("Docs", "Ask")]);
    expect(Resources.formatChatOwnChoice("Login", "Bypass permissions")).toBe("The chat “Login” keeps its own choice: Bypass permissions.");
  });

  it("names another model with the effort and speed chosen for it, and leaves both out of their own notes", () => {
    expect(notes(own, new ChatMemberSettings("small", "high", "fast"))).toEqual([[note("Small 5, High effort, Fast speed")], [], [], []]);
    expect(notes(own, new ChatMemberSettings("small", null))).toEqual([[note("Small 5")], [], [], []]);
    expect(notes(own, new ChatMemberSettings("claude-tiny-4", null))).toEqual([[note(ProviderModel.nameOf("claude-tiny-4"))], [], [], []]);
  });

  it("names another effort or speed of the same model, and says nothing of a chat that chose what the teammate runs", () => {
    expect(notes(own, new ChatMemberSettings("large-5", "high", "fast"))).toEqual([[], [note("High effort")], [note("Fast speed")], []]);
    expect(notes(own, new ChatMemberSettings("large", "medium", "standard"))).toEqual([[], [], [], []]);
    expect(notes(own, new ChatMemberSettings("large", null, "turbo"))[2]).toEqual([note("Turbo speed")]);
    expect(notes(new ChatMemberSettings("gone", null), new ChatMemberSettings("gone", null, "fast"))).toEqual([[], [], [note("Fast speed")], []]);
  });

  it("takes each setting a chat leaves out from the teammate's own, as its replies there do", () => {
    const small = new ChatMemberSettings("small", "low", "fast");

    expect(notes(small, new ChatMemberSettings(null, "high"))).toEqual([[], [note("High effort")], [], []]);
    expect(notes(small, new ChatMemberSettings(null, null, "standard"))).toEqual([[], [], [note("Standard speed")], []]);
    expect(notes(small, new ChatMemberSettings("small", null))).toEqual([[], [], [], []]);
    expect(notes(small, new ChatMemberSettings("large", null))).toEqual([[note("Large 5, Low effort, Fast speed")], [], [], []]);
    expect(notes(new ChatMemberSettings(null, null), new ChatMemberSettings(null, "high"))).toEqual([[], [note("High effort")], [], []]);
  });

  it("names a chat that leaves the effort or speed to the model, unless the dialog shows the model's own", () => {
    const left = new ChatMemberSettings(null, null, null, null, true, true);
    const [effort, speed] = [note("Model default effort"), note("Model default speed")];

    expect(notes(new ChatMemberSettings("large", "high", "fast"), left)).toEqual([[], [effort], [speed], []]);
    expect(notes(new ChatMemberSettings("small", "high", "fast"), new ChatMemberSettings("small", null, null, null, true, true))).toEqual([[], [effort], [speed], []]);
    expect(notes(new ChatMemberSettings("large", "medium", "standard"), left)).toEqual([[], [], [], []]);
    expect(notes(new ChatMemberSettings("large", null), left)).toEqual([[], [], [], []]);
    expect(notes(new ChatMemberSettings("small", null), left)).toEqual([[], [], [], []]);
    expect(notes(new ChatMemberSettings("small", "high", "fast"), new ChatMemberSettings("large", null, null, null, true, true)).slice(1)).toEqual([[], [], []]);
  });

  it("names the provider a chat uses instead of the teammate's own with its model, and leaves that chat out of the mode, effort and speed notes", () => {
    const home = new Provider("p2", "claude", "Home", "D:/home", AuthStatus.LoggedIn, null, null, null, null, "t");
    const read = (chosen: ChatMemberSettings): readonly (readonly string[])[] => {
      const shown = new ChatOwnChoices([chat("Docs", "bypass", chosen)], catalog, new ChatMemberSettings("large", null, null, "p1"), [home]);
      return [shown.modelNotes(), shown.effortNotes(), shown.speedNotes(), shown.modeNotes(null)];
    };

    expect(read(new ChatMemberSettings(null, null, null, "p2"))).toEqual([[note("Home")], [], [], []]);
    expect(read(new ChatMemberSettings("opus", "high", "fast", "p2"))).toEqual([[note(`Home, ${ProviderModel.nameOf("opus")}, High effort, Fast speed`)], [],
      [], []]);
    expect(read(new ChatMemberSettings("small", null, null, "p1"))).toEqual([[note("Small 5")], [], [], [note("Bypass permissions")]]);
  });

  it("names three chats and counts the rest, naming a fourth when it is the last", () => {
    const named = (count: number): readonly string[] =>
      choices(own, ...Array.from({ length: count }, (_, index) => chat(`Chat ${index + 1}`, "bypass"))).modeNotes(null);

    expect(named(4)).toEqual([1, 2, 3, 4].map(t => Resources.formatChatOwnChoice(`Chat ${t}`, "Bypass permissions")));
    expect(named(5)).toEqual([...[1, 2, 3].map(t => Resources.formatChatOwnChoice(`Chat ${t}`, "Bypass permissions")), Resources.formatMoreChatOwnChoices(2)]);
    expect(Resources.formatMoreChatOwnChoices(2)).toBe("2 more chats keep their own choice.");
  });
});
