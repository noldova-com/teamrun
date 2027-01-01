/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { MergeRule, MergeRuleKind } from "@noldova/git.hosting.protocol";
import { ChatWork, MessageStatus, NodeType, PersonFlag, ProviderKindInstallation, ProviderKindInstallState, ProviderUse } from "@noldova/teamrun.protocol";

import { ChatAction } from "../src/app/enums/chat-action";
import { TeammateStatus } from "../src/app/enums/teammate-status";
import { TeammateStopReason } from "../src/app/enums/teammate-stop-reason";
import { ProviderRemovalLine } from "../src/app/models/provider-removal-line";
import { WakeEnding } from "../src/app/models/wake-ending";
import { Resources } from "../src/resources";

describe("Resources", () => {
  it("titles every chat action's failure, each its own", () => {
    const titles = Object.values(ChatAction).map(t => Resources.chatActionTitles[t]);

    expect([titles.every(t => t.startsWith("Couldn't ")), new Set(titles).size]).toEqual([true, Object.values(ChatAction).length]);
  });

  it("titles each provider action's failure with the provider's name, and with the action's own title for a provider the window doesn't know", () => {
    expect(Object.entries(Resources.providerActionTitles).map(([action, title]) => [action, title("GitHub Copilot")])).toEqual([
      [ChatAction.AddProvider, "Couldn't add GitHub Copilot"],
      [ChatAction.ChangeProvider, "Couldn't change GitHub Copilot"],
      [ChatAction.EnableProvider, "Couldn't enable GitHub Copilot"],
      [ChatAction.DisableProvider, "Couldn't disable GitHub Copilot"],
      [ChatAction.CheckProvider, "Couldn't check GitHub Copilot's sign-in"],
      [ChatAction.SignIn, "Couldn't sign in to GitHub Copilot"],
      [ChatAction.SignOut, "Couldn't sign out of GitHub Copilot"],
      [ChatAction.InstallKind, "Couldn't install GitHub Copilot"],
      [ChatAction.RemoveProvider, "Couldn't remove GitHub Copilot"],
      [ChatAction.InstallTool, "Couldn't install GitHub Copilot's tool"]
    ]);
    expect([Resources.formatProviderActionTitle(ChatAction.SignOut, "Grok"), Resources.formatProviderActionTitle(ChatAction.SignOut, null)])
      .toEqual(["Couldn't sign out of Grok", Resources.chatActionTitles[ChatAction.SignOut]]);
  });

  const texts = (value: unknown): readonly string[] => {
    if (Object.isString(value) || Object.isFunction(value))
      return [String(value)];
    if (value instanceof Map)
      return [...value.values()].flatMap(t => texts(t));
    if (Object.isObject(value))
      return Object.values(value).flatMap(t => texts(t));
    return [];
  };

  it("names the provider types the search looks for, up to five and then the others, one alone and the last after and", () => {
    expect([["Codex"], ["Codex", "Grok CLI"], ["A", "B", "C", "D", "E"], ["A", "B", "C", "D", "E", "F"]].map(t => Resources.formatLookingFor(t))).toEqual([
      "Looking for Codex…", "Looking for Codex and Grok CLI…", "Looking for A, B, C, D and E…", "Looking for A, B, C, D, E and the others…"]);
  });

  it("says a sign-in didn't finish before its command ended, and before it signed in for a terminal with no command", () => {
    expect([Resources.formatSignInUnfinished("cursor-agent login"), Resources.formatSignInUnfinished(null)])
      .toEqual(["Sign-in didn't finish: the terminal closed before cursor-agent login ended.", Resources.signInUnfinished]);
  });

  it.each([
    { count: 1, expected: "Goes to 1 teammate" },
    { count: 3, expected: "Goes to 3 teammates" }
  ])("says a message to several goes to $count teammate(s)", ({ count, expected }) => {
    expect(Resources.formatOrganizationReach(count)).toBe(expected);
  });

  it.each([
    { names: ["Bob"], isInBox: true, expected: "This message didn't reach Bob. Send it again to reach that teammate." },
    { names: ["Alice", "Bob"], isInBox: true, expected: "This message didn't reach Alice and Bob. Send it again to reach them." },
    { names: ["Alice", "Bob"], isInBox: false,
      expected: "An earlier message didn't reach Alice and Bob. The box has changed since, so sending goes to everyone." }
  ])("names whom a message to a group didn't reach: $names, the message still in the box: $isInBox", ({ names, isInBox, expected }) => {
    expect(Resources.formatOrganizationMissed(names, isInBox)).toBe(expected);
  });

  it.each([
    { names: [], expected: "You wrote this to a group without teammates, and it isn't sent:" },
    { names: ["Alice", "Bob"], expected: "You wrote this to Alice and Bob, and it isn't sent:" }
  ])("names whom a message an earlier version kept was written to: $names", ({ names, expected }) => {
    expect(Resources.formatOrganizationLeftDraft(names)).toBe(expected);
  });

  it("names one, two or more teammates whose replies stop, and says how many stop", () => {
    expect([["Ada"], ["Ada", "Bob"], ["Ada", "Bob", "Carol"]].map(t => [Resources.formatStopReplies(t.length), Resources.formatNames(t)]))
      .toEqual([[Resources.cancelReplyLabel, "Ada"], ["Stop both replies", "Ada and Bob"], ["Stop all 3 replies", "Ada, Bob and Carol"]]);
  });

  it("ends the words for running work with one ellipsis", () => {
    expect(["Running a command", "Reading a long file…"].map(t => Resources.formatOngoing(t))).toEqual(["Running a command…", "Reading a long file…"]);
  });

  it("names whom a teammate's sent messages went to, and a teammate when it can't name them", () => {
    expect([[], ["Ada"], ["Ada", "Bob"]].map(t => Resources.formatNamesTo("Lead", t))).toEqual(["Lead to a teammate", "Lead to Ada", "Lead to Ada, Bob"]);
  });

  it("names an Organization chat after whom it talks to", () => {
    expect(Resources.formatOrganizationChat("Ada")).toBe("Chat with Ada");
  });

  it("qualifies a TeamRun method or event name with the module's id", () => {
    expect(Resources.formatQualifiedName("MessagePage")).toBe("teamrun.messagePage");
    expect(Resources.formatQualifiedName("StateResyncRequested")).toBe("teamrun.stateResyncRequested");
  });

  it("says in a sentence why fast mode can't serve, generally for a reason it doesn't know, and nothing while it is pending", () => {
    expect(Resources.formatSpeedUnavailable("extra_usage_disabled"))
      .toBe("Fast mode needs usage credits, which are turned off. Replies run at standard speed.");
    expect(Resources.formatSpeedUnavailable("cooldown"))
      .toBe("Fast mode reached its rate limit and comes back after a cooldown. Replies run at standard speed.");
    expect(Resources.formatSpeedUnavailable("unknown")).toBe("Fast mode isn't available now. Replies run at standard speed.");
    expect(Resources.formatSpeedUnavailable("pending")).toBeNull();
    expect(Resources.formatSpeedUnavailable("tier_not_served", "Flex")).toBe("The provider served another speed. Replies run at Flex speed.");
    expect(Object.keys(Resources.speedReasons)).toEqual(["free", "preference", "extra_usage_disabled", "network_error", "not_first_party", "disabled_by_env",
      "model_not_allowed", "sdk_opt_in_required", "cooldown", "tier_not_served"]);
    expect(Object.values(Resources.speedReasons).every(t => /^[A-Z].*\.$/.test(t))).toBe(true);
  });

  it("says how long ago in minutes, then in whole hours, then in whole days", () => {
    expect([0, 1, 59, 60, 23 * 60 + 59, 24 * 60, 50 * 60].map(t => Resources.formatAgo(t)))
      .toEqual(["just now", "1 min ago", "59 min ago", "1 h ago", "23 h ago", "1 d ago", "2 d ago"]);
  });

  it("names a task by its whole command up to 200 characters, and ends a longer one with one ellipsis after a whole character", () => {
    const fits = ["npm test", "x".repeat(200), "\u{1F600}".repeat(110), "\u{1F600}".repeat(200)];
    const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";

    expect(fits.map(t => Resources.formatTaskTitle(t))).toEqual(fits);
    expect(["x".repeat(201), "\u{1F600}".repeat(201), "x".repeat(199) + " done", "x".repeat(198) + family].map(t => Resources.formatTaskTitle(t)))
      .toEqual(["x".repeat(200) + "…", "\u{1F600}".repeat(200) + "…", "x".repeat(199) + "…", "x".repeat(198) + "…"]);
  });

  it("names the teammate an error is about", () => {
    expect(Resources.formatTeammateError("Alice", "Reply in progress")).toBe("@Alice: Reply in progress");
  });

  it("counts a teammate's files, one as a file, and names the first two and how many more", () => {
    const counted = [["PLAN.md"], ["PLAN.md", "README.md"], ["NOTE.md", "1080.md", "PLAN.md"]].map(t => Resources.formatTeammateDocuments(t));

    expect(counted).toEqual(["1 file · PLAN.md", "2 files · PLAN.md, README.md", "3 files · NOTE.md, 1080.md, +1"]);
  });

  it("never calls a provider an account in a text it holds or writes, leaving the organization chart's icon name and the order of a provider's accounts alone", () => {
    const gitSettingsPageNeverShown = "git.accounts";
    const orderOfAccounts = ["oneAccountLabel", "accountsResetSoonestLabel", "formatOneAccount", "formatAccountOrder", "formatShortAccountOrder", "formatAccountResets"];
    const all = Object.getOwnPropertyNames(Resources).filter(t => !orderOfAccounts.includes(t)).flatMap(t => texts(Object.getOwnPropertyDescriptor(Resources, t)?.value));

    expect(all.length).toBeGreaterThan(400);
    expect(all.filter(t => /account/i.test(t) && t !== Resources.organizationEditIcon && t !== gitSettingsPageNeverShown)).toEqual([]);
  });

  it("names a provider choice once when its label repeats the kind's name", () => {
    expect(Resources.formatMention("Coder")).toBe("@Coder");
    expect(Resources.formatProviderChoice("Codex", "Codex")).toBe("Codex");
    expect(Resources.formatProviderChoice("Codex", "Work")).toBe("Codex · Work");
    expect(Resources.formatLocalProvider("Work")).toBe("Work · This computer");
  });

  it("joins a teammate's role and department, leaving out what is missing, and gives nothing when both are", () => {
    expect([Resources.formatOrganizationRoleIn("Review", "Design"), Resources.formatOrganizationRoleIn("", "Design"), Resources.formatOrganizationRoleIn("Review", null),
      Resources.formatOrganizationRoleIn(null, null)]).toEqual(["Review · Design", "Design", "Review", null]);
  });

  it("names a teammate's model on its organization card and details by a file path's model name, with its effort when it has one", () => {
    expect([Resources.formatOrganizationModel("/models/Qwen3-4B-Q4_K_M.gguf", "high"), Resources.formatOrganizationModel("gpt-5", null)])
      .toEqual(["Qwen3-4B-Q4_K_M · high", "gpt-5"]);
  });

  it("names a unit with its type in a choice, or alone when it has none, and labels a type's edit button with its name", () => {
    const team = new NodeType("team", "Team", null, null, "c", "u");

    expect([Resources.formatOrganizationDepartmentOption("Design", team), Resources.formatOrganizationDepartmentOption("Design", null),
      Resources.formatOrganizationEditType("Team")]).toEqual(["Design (Team)", "Design", "Edit Team"]);
  });

  it("names a unit's name field, its Delete and its Remove by its type, and calls it a unit when it has none", () => {
    const team = new NodeType("team", "Team", null, null, "c", "u");

    expect([team, null].map(t => [Resources.formatOrganizationUnitNameLabel(t), Resources.formatOrganizationDeleteUnit(t), Resources.formatOrganizationRemoveUnit(t)]))
      .toEqual([["Team name", "Delete Team", "Remove Team"], ["Unit name", "Delete unit", "Remove unit"]]);
  });

  it("asks before deleting a department or moving a member out of its unit, saying where what it held goes", () => {
    expect([Resources.formatOrganizationDeleteDepartment("Design", null), Resources.formatOrganizationDeleteDepartment("Web", "Build"),
      Resources.formatOrganizationRemoveMember("Alice", "Design")]).toEqual([
      "Delete Design? Its units move up to report to you, and its members leave every unit.",
      "Delete Web? Its units and members move to Build.",
      "Move Alice out of Design? Alice will report to you."
    ]);
  });

  it("counts the organization's teammates and departments, one in the singular", () => {
    expect([Resources.formatOrganizationHeadcount(0, 0), Resources.formatOrganizationHeadcount(1, 1), Resources.formatOrganizationHeadcount(2, 3)])
      .toEqual(["0 teammates · 0 units", "1 teammate · 1 unit", "2 teammates · 3 units"]);
  });

  it("sums up a department by its people's statuses in the status key's order, and says nothing when it has no one", () => {
    expect([Resources.formatOrganizationDepartmentSummary([TeammateStatus.Idle, TeammateStatus.Working, TeammateStatus.Idle, TeammateStatus.UsageLimit]),
      Resources.formatOrganizationDepartmentSummary([])]).toEqual(["1 working · 2 idle · 1 usage limit", ""]);
  });

  it("says why a teammate can't work, by its provider's name unless the provider is gone", () => {
    expect(Object.values(TeammateStopReason).map(t => Resources.formatStopReason(t, "Work"))).toEqual(["Its provider was deleted", "Work is turned off",
      "Work is signed out", "TeamRun doesn't know Work's kind of provider"]);
  });

  it("quotes a flag in its answer, before the name of who is asked on a line of its own and what is already written", () => {
    const flag = new PersonFlag("f1", "c1", "alice", "m1", 1, "Which branch?", "2026-12-14T08:00:00.000Z");

    expect([Resources.formatNamedFlagQuote(flag, "Alice"), Resources.formatNamedFlagQuote(flag, undefined)]).toEqual(["@Alice\n\n> Which branch?\n\n", "> Which branch?\n\n"]);
    expect([Resources.formatFlagAnswer([Resources.formatFlagQuote(flag)], undefined, ""), Resources.formatFlagAnswer(["> First?", Resources.formatFlagQuote(flag)], "Alice", "main")])
      .toEqual(["> Which branch?\n\n", "> First?\n\n> Which branch?\n\n@Alice\n\nmain"]);
  });

  it("says how long a card's work has run in seconds, minutes, or hours and minutes, with how many more run, and what share of usage is used", () => {
    expect([Resources.formatOrganizationNowFor(-1, 0), Resources.formatOrganizationNowFor(59_999, 0), Resources.formatOrganizationNowFor(312_000, 2),
      Resources.formatOrganizationNowFor(3_600_000, 0), Resources.formatOrganizationNowFor(5_520_000, 1), Resources.formatOrganizationUsage(0.544)])
      .toEqual(["0 s", "59 s", "5 min +2", "1 h 0 min", "1 h 32 min +1", "54%"]);
  });

  it("writes the composer's accessible names and unavailable choices", () => {
    expect(Resources.formatRemoveAttachment("notes.txt")).toBe("Remove attachment: notes.txt");
    expect(Resources.formatChatPermissions("Accept edits")).toBe("Permissions in this chat: Accept edits");
    expect(Resources.formatChatPermissionsOf("Claude Code")).toBe("Permissions in this chat · Claude Code");
    expect(Resources.formatOwnDefaultMode("Opus")).toBe("Opus's default");
    expect(Resources.formatChangeDefaultMode("Opus")).toBe("Change Opus's default…");
    expect(Resources.formatPicker("@Coder · GPT-6 Sol · Medium · Personal · Codex")).toBe("Model and effort: @Coder · GPT-6 Sol · Medium · Personal · Codex");
    expect(Resources.formatPermissionsAndPicker("Full Access", "@Coder · GPT-6 Sol · Medium"))
      .toBe("Permissions, model and effort: Full Access, @Coder · GPT-6 Sol · Medium");
    expect(Resources.formatUnavailable("Offline")).toBe("Offline (unavailable)");
    expect(Resources.formatUnlisted("old-model")).toBe("old-model (not offered right now)");
  });

  it("names the picker's teammate rows, a model it can't choose and its provider's default model", () => {
    expect(Resources.formatMention("Alice")).toBe("@Alice");
    expect(Resources.formatAppliesInChat("Alice")).toBe("Applies to @Alice in this chat.");
    expect(Resources.formatMakeDefault("Alice")).toBe("Make it @Alice's default");
    expect(Resources.formatUseOwnSettings(Resources.formatMention("Alice"))).toBe("Use @Alice's own settings");
    expect(Resources.formatModelUnavailable("GPT-6 Terra", "needs Codex 0.167")).toBe("GPT-6 Terra · needs Codex 0.167");
    expect(Resources.formatPercentLeft(82)).toBe("82% left");
    expect(Resources.formatEditTeammate("Alice")).toBe("Edit Alice…");
    expect(Resources.formatProviderDefault("Codex", "GPT-6.1-Sol")).toBe("Codex's default · GPT-6.1-Sol");
    expect(Resources.formatProviderDefault("Codex", null)).toBe("Codex's default");
    expect([Resources.formatDefaultModel("Opus 5.5"), Resources.formatDefaultModel(null)]).toEqual(["Default model · Opus 5.5", "Default model"]);
  });

  it("says chat, never conversation, in every text it holds", () => {
    const values = Object.values(Resources).flatMap((t: unknown) => t instanceof Map ? [...t.values()] : Object.isObject(t) ? Object.values(t) : [t]);
    const texts = values.flatMap((t: unknown) => Object.isString(t) && t.includes(" ") ? [t] : []);

    expect(texts).toContain(Resources.newConversationLabel);
    expect(texts.filter(t => /conversation/i.test(t))).toEqual([]);
  });

  it("words the Projects view's questions and its Show more", () => {
    expect(Resources.formatDeleteText("First")).toBe("\"First\" and its messages are removed. This cannot be undone.");
    expect(Resources.formatReplaceFolderText("/work/site", "/work/docs"))
      .toBe("From the next turn, this chat's teammates work in \"/work/docs\" instead of \"/work/site\". No files are copied, moved or changed.");
    expect(Resources.formatAttachedFolderKept("site")).toBe("The folder attached to it, \"site\", and its files stay as they are.");
    const later = "of its files that a rewind can put back. If that fails, it tries again at each start, and Settings shows what is left under “Files without a chat”. "
      + "The folder itself stays.";
    expect(Resources.formatForgetText("repo")).toBe(`"repo" and every chat under it are removed from TeamRun. TeamRun then deletes any checkpoints it has, the saved states ${later}`);
    expect(Resources.formatForgetText("repo", 0)).toBe("\"repo\" and every chat under it are removed from TeamRun. The folder itself stays.");
    expect(Resources.formatForgetText("repo", 1)).toBe(`"repo" and every chat under it are removed from TeamRun. TeamRun then deletes its checkpoint, the saved state ${later}`);
    expect(Resources.formatForgetText("repo", 37)).toBe(`"repo" and every chat under it are removed from TeamRun. TeamRun then deletes its 37 checkpoints, the saved states ${later}`);
    expect(Resources.formatForgetText("repo", 0)).toBe("\"repo\" and every chat under it are removed from TeamRun. The folder itself stays.");
    expect(Resources.formatForgetText("repo", 1)).toBe("\"repo\" and every chat under it are removed from TeamRun, and its checkpoint, the saved state of "
      + "its files that a rewind can put back, is deleted from disk. The folder itself stays.");
    expect(Resources.formatForgetText("repo", 37)).toBe("\"repo\" and every chat under it are removed from TeamRun, and its 37 checkpoints, the saved states "
      + "of its files that a rewind can put back, are deleted from disk. The folder itself stays.");
    expect(Resources.formatShowMore(2)).toBe("Show 2 more");
  });

  it("asks before an unrestricted mode with its description before the warning, and the warning alone for a mode without one", () => {
    const warning = "Codex won't ask you before it acts, and its own restrictions are off. Choose it only for work you'd let it do unattended.";

    expect(Resources.formatUnrestrictedModeText("Codex", "Edits files anywhere.")).toBe(`Edits files anywhere. ${warning}`);
    expect(Resources.formatUnrestrictedModeText("Codex", null)).toBe(warning);
    expect([Resources.formatUnrestrictedModeTitle("Full Access"), Resources.formatUseMode("Full Access")]).toEqual(["Use Full Access?", "Use Full Access"]);
  });

  it("names an effort level by its id with a capital, and no level as the model's default", () => {
    expect([Resources.formatEffort("xhigh"), Resources.formatEffort("low"), Resources.formatEffort(null)]).toEqual(["Xhigh", "Low", "Model default"]);
    expect(Resources.noEffortLevels).toBe("Effort levels unavailable. The model's default is used.");
  });

  it("heads each reply a chat's wake names by how it ended, and one that ended without text", () => {
    expect([MessageStatus.Cancelled, MessageStatus.Failed, MessageStatus.Interrupted].map(t => Resources.formatWakeReplyHeading("Bob", t, "Done.")))
      .toEqual(["Bob · Cancelled", "Bob · Failed", "Bob · Interrupted"]);
    expect([null, "Done."].map(t => Resources.formatWakeReplyHeading("Bob", MessageStatus.Completed, t)))
      .toEqual(["Bob replied without text.", "Bob replied:"]);
    expect([new WakeEnding("It broke"), new WakeEnding(null, "s1"), new WakeEnding(null, "s1", "Ann", [], 3)]
      .map(t => Resources.formatWakeReplyHeading("Bob", MessageStatus.Failed, null, t))).toEqual(["Bob · Failed: It broke", "Bob · Stopped by you", "Bob · 3 replies stopped by Ann"]);
    expect(Resources.formatWakeReplyHeading("Bob", MessageStatus.Completed, null, new WakeEnding("No usage is left"))).toBe("Bob · Didn't start: No usage is left");
  });

  it("names a reminder by the time it was due and says why it started no reply", () => {
    expect([Resources.formatTaskWakeLabel("reminder", "07:03", null),
      Resources.formatTaskWakeLabel("reminder", "Dec 22 at 07:03", "its provider is turned off"),
      Resources.formatTaskWakeLabel("reminder", null, null)])
      .toEqual(["Reminder for 07:03", "Reminder for Dec 22 at 07:03 · Not started: its provider is turned off", "Reminder for an earlier time"]);
    expect([1, 2].map(t => Resources.formatWorkReminders(t))).toEqual(["1 reminder", "2 reminders"]);
  });

  it("says in words whom a teammate's message didn't reach, and counts such messages", () => {
    expect([Resources.formatTaskWakeLabel("unreached", "Alice and Carol", null, "Bob"), Resources.formatTaskWakeLabel("unreached", null, null),
      Resources.formatTaskWakeLabel("unreached", "Alice", "notStarted", "Bob"), Resources.formatTaskWakeLabel("unreached", "Carol", "unanswered", "Bob"),
      Resources.formatTaskWakeLabel("unreached", "Carol", "unanswered")])
      .toEqual(["Told Bob that its message didn't reach Alice and Carol", "Told a teammate that its message didn't reach its teammate",
        "A message from Bob didn't reach Alice", "Bob got no answer from Carol", "A teammate got no answer from Carol"]);
    expect([1, 2].map(t => Resources.formatWorkTeamRunNotes(t))).toEqual(["1 note from TeamRun", "2 notes from TeamRun"]);
    expect(Resources.formatTasksWakeLabel(3, 0, 0, 1, 1)).toBe("1 task finished · 1 reminder · 1 note from TeamRun");
  });

  it("names a sub-agent's or command's wake by its kind and name, says how it ended only if it didn't succeed, and names one with no name by its chat", () => {
    expect([0, 2].map(t => Resources.formatTasksWakeLabel(3, t))).toEqual(["3 tasks finished", "3 tasks finished · 2 failed"]);
    expect(["subAgent", "command"].map(t => Resources.formatTaskWakeLabel(t, "Search", "ended as completed")))
      .toEqual(["Sub-agent \"Search\"", "Background task \"Search\""]);
    expect(["subAgent", "command"].map(t => Resources.formatTaskWakeLabel(t, "Search", null)))
      .toEqual(["Sub-agent \"Search\" · Didn't come back", "Background task \"Search\" · Stopped"]);
    expect(["subAgent", "command"].map(t => Resources.formatTaskWakeLabel(t, null, null)))
      .toEqual(["A sub-agent of this chat · Didn't come back", "A background task of this chat · Stopped"]);
    expect(["exited with code 0", "exited with code 1", "exited with code -2", "was ended by SIGTERM", "couldn't run: spawn npm ENOENT", "ended as failed",
      "timed out"].map(t => Resources.formatTaskWakeLabel("command", "Build", t)))
      .toEqual(["Background task \"Build\"", "Background task \"Build\" · Failed (exit code 1)",
        "Background task \"Build\" · Failed (exit code -2)", "Background task \"Build\" · Stopped (SIGTERM)",
        "Background task \"Build\" · Failed: spawn npm ENOENT", "Background task \"Build\" · Failed", "Background task \"Build\" · Timed out"]);
  });

  it("words a reply's activity for one and for many", () => {
    expect(Resources.formatProvenance("codex", null, "high")).toBe("codex · high");
    expect(Resources.formatProvenance(null, "gpt-5", null, Resources.formatChosenWindow("1M"))).toBe("gpt-5 · 1M context window");
    expect([1, 2].map(t => Resources.formatCommandCount(t))).toEqual(["ran 1 command", "ran 2 commands"]);
    expect([1, 2].map(t => Resources.formatEditCount(t))).toEqual(["edited 1 file", "edited 2 files"]);
    expect([1, 2].map(t => Resources.formatReadCount(t))).toEqual(["read 1 file", "read 2 files"]);
    expect([1, 2].map(t => Resources.formatSearchCount(t))).toEqual(["searched once", "searched 2 times"]);
    expect([1, 2].map(t => Resources.formatThoughtCount(t))).toEqual(["thought once", "thought 2 times"]);
    expect([1, 2].map(t => Resources.formatOtherStepCount(t, false))).toEqual(["1 more step", "2 more steps"]);
    expect([1, 2].map(t => Resources.formatOtherStepCount(t, true))).toEqual(["1 step", "2 steps"]);
    expect(Resources.formatActivitySummary(["ran 1 command", "read 2 files"])).toBe("Ran 1 command, read 2 files");
    expect(Resources.formatActivitySummary([])).toBe("");
    expect([1, 2].map(t => Resources.formatAddCount(t))).toEqual(["added 1 file", "added 2 files"]);
    expect([1, 2].map(t => Resources.formatMoveCount(t))).toEqual(["moved 1 file", "moved 2 files"]);
    expect([1, 2].map(t => Resources.formatDeleteCount(t))).toEqual(["deleted 1 file", "deleted 2 files"]);
    expect([1, 3].map(t => Resources.formatShowMoreFiles(t))).toEqual(["Show 1 more file", "Show 3 more files"]);
    expect([null, "D:/copilot-work"].map(t => Resources.formatWithPlanChange("Note.", "copilot", t))).toEqual([
      `Note. If your Copilot plan changed, sign in again by running copilot login in a terminal, then choose ${Resources.refreshModelsLabel}; until then Copilot keeps the old plan's models.`,
      `Note. If your Copilot plan changed, sign in again by running copilot login in a terminal with COPILOT_HOME set to D:/copilot-work, then choose ${Resources.refreshModelsLabel}; until then Copilot keeps the old plan's models.`
    ]);
    expect(Resources.formatWithPlanChange("Note.", "claude", "D:/claude")).toBe("Note.");
  });

  it("writes a duration in its two largest units, a second at least", () => {
    expect([-500, 0, 499, 12_400, 65_000, 3_599_000, 7_260_000].map(t => Resources.formatDuration(t))).toEqual(["1s", "1s", "1s", "12s", "1m 5s", "59m 59s", "2h 1m"]);
    expect(Resources.formatWorkedFor("3s")).toBe("Worked for 3s");
    expect(Resources.formatWorkingFor("3s")).toBe("Working for 3s");
    expect(Resources.formatThinkingFor("3s")).toBe("Thinking… 3s");
    expect(Resources.formatSavingCheckpointFor("3s")).toBe("Saving a checkpoint… 3s");
  });

  it("words a reply's running tasks for one and for many", () => {
    expect([Resources.formatRunningTasks(1), Resources.formatRunningTasks(3)]).toEqual(["1 task running", "3 tasks running"]);
  });

  it("words a reply's task count and running background agents for one and for many, and what choosing them opens", () => {
    expect([Resources.formatTaskCount(1), Resources.formatTaskCount(3), Resources.formatRunningAgents(1), Resources.formatRunningAgents(2)])
      .toEqual(["1 task", "3 tasks", "1 agent running", "2 agents running"]);
    expect([Resources.formatOpenPanel("Sub-agents"), Resources.formatRunningWorkName("1 agent running", "Sub-agents")])
      .toEqual(["Open Sub-agents", "1 agent running, open Sub-agents"]);
  });

  it("words the questions before deleting or moving a chat without a project, by how many files its folder holds", () => {
    expect(Resources.formatDeleteWithFilesText("Scratch", 1)).toBe("\"Scratch\", its messages and the 1 file it holds are removed. This cannot be undone. "
      + "To keep the chat and its files, move it to a folder instead.");
    expect(Resources.formatDeleteWithFilesText("Scratch", 3)).toBe("\"Scratch\", its messages and the 3 files it holds are removed. This cannot be undone. "
      + "To keep the chat and its files, move it to a folder instead.");
    expect(Resources.formatMoveText(1, "site"))
      .toBe("The 1 file this chat holds is copied to \"site\", and the chat goes on there. Its own Git history isn't copied.");
    expect(Resources.formatMoveText(2, "site"))
      .toBe("The 2 files this chat holds are copied to \"site\", and the chat goes on there. Its own Git history isn't copied.");
  });

  it("names a new provider by the first free name, then numbers the last one, and words the add panel's install lines", () => {
    expect(Resources.nextProviderName([])).toBe("Personal");
    expect(Resources.nextProviderName(["personal"])).toBe("Work");
    expect(Resources.nextProviderName(["Personal", "Work", "Lab", "Spare"])).toBe("Spare 2");
    expect(Resources.nextProviderName(["Personal", "Work", "Lab", "Spare", "Spare 2"])).toBe("Spare 3");
    expect(Resources.nextProviderName(["Personal", "Work", "Lab", "Spare", "spare 3"])).toBe("Spare 2");
    expect([Resources.formatUnavailableStep("It needs unzip."), Resources.formatUnavailableStep(null)])
      .toEqual(["It needs unzip. Once it has, choose Try again.", "TeamRun can't install it on this computer. Choose Try again to check again."]);
    expect(Resources.formatShownAs("Work", "Claude Code")).toBe("Shown as \"Work · Claude Code\"");
    expect([Resources.formatKindInstalledNote(null), Resources.formatKindInstalledNote("0.166.0")]).toEqual(["Installed", "Installed · 0.166.0"]);
    expect([Resources.formatKindUnavailableNote("tar"), Resources.formatKindUnavailableNote(null)]).toEqual(["Needs tar first", "Can't install here"]);
    expect(Resources.formatAddInstalling("Claude Code", new ProviderKindInstallation("claude", ProviderKindInstallState.Installing, null, 43_000_000, 100_000_000)))
      .toBe("Installing Claude Code: downloading 41 of 96 MB");
    expect(Resources.formatAddInstalling("Claude Code", new ProviderKindInstallation("claude", ProviderKindInstallState.Installing, null, 0, 0, null, null, false)))
      .toBe("Installing Claude Code: setting up");
    expect(Resources.formatAddInstalling("Claude Code", new ProviderKindInstallation("claude", ProviderKindInstallState.Installing)))
      .toBe("Installing Claude Code: starting");
    const waiting = new ProviderKindInstallation("codex", ProviderKindInstallState.Installing, null, 0, 0, "0.178.0", null, true, null, null, null, true);
    expect([Resources.formatKindInstalling("Codex", waiting), Resources.formatInstalling(waiting)]).toEqual(["Updating Codex once nothing uses it", "Updating once nothing uses it"]);
    expect(Resources.formatToolInstallFailed("Grok CLI")).toBe("The install command ended without installing Grok CLI. Choose Add to run it again.");
  });

  it("says in the question before a provider's removal who uses it and where each one goes", () => {
    const [one, more] = [["Reviewer"], ["Reviewer", "Tester", "Writer"]];
    const said = (use: ProviderUse, names: readonly string[], next: string | null): string =>
      Resources.formatRemoveQuestion([new ProviderRemovalLine(use, names, next)]).slice(Resources.removeQuestion.length + 1);

    expect([said(ProviderUse.Own, one, "Spare"), said(ProviderUse.Own, more, "Spare")])
      .toEqual(["@Reviewer uses it and goes on with Spare.", "@Reviewer, @Tester and @Writer use it and go on with Spare."]);
    expect([said(ProviderUse.WorksOn, one, "Spare"), said(ProviderUse.WorksOn, more, "Spare")])
      .toEqual(["@Reviewer works on it now and goes on with Spare.", "@Reviewer, @Tester and @Writer work on it now and go on with Spare."]);
    expect([said(ProviderUse.Chat, one, "Spare"), said(ProviderUse.Chat, more, "Spare")])
      .toEqual(["@Reviewer uses it in a chat and goes on with Spare there.", "@Reviewer, @Tester and @Writer use it in a chat and go on with Spare there."]);
    expect([said(ProviderUse.Listed, one, "Spare"), said(ProviderUse.Listed, more, "Spare"), said(ProviderUse.Listed, one, null)]).toEqual([
      "@Reviewer only has it in their Sustain list and stays on Spare.", "@Reviewer, @Tester and @Writer only have it in their Sustain list and stay on Spare.",
      "@Reviewer only has it in their Sustain list."]);
    expect([said(ProviderUse.Own, one, null), said(ProviderUse.WorksOn, more, null)]).toEqual([
      "@Reviewer uses it and will stop answering until you give them another provider.",
      "@Reviewer, @Tester and @Writer use it and will stop answering until you give them another provider."]);
  });

  it("words the Teammates, Providers and MCP servers views' questions, row actions, hints and failures", () => {
    expect(Resources.formatRowAction("Edit", "Alice")).toBe("Edit Alice");
    expect(Resources.formatOwnMcpServersUnread("codex was not found")).toBe("TeamRun couldn't read its configuration: codex was not found");
    expect(Resources.formatDeleteTeammate("Alice")).toBe("Delete @Alice? Their memberships will be removed. Existing messages will keep their name.");
    expect(Resources.formatRemoveQuestion([])).toBe("Remove it? Its folder and sign-in stay on this computer.");
    expect(Resources.profileHintFor("codex")).toBe(
      "Choose the Codex profile that holds your CLI sign-in (usually the .codex folder in your home directory). TeamRun can sign Codex in too: choose Sign in in the provider's menu.");
    expect(Resources.profileHintFor("claude")).toBe("Choose your Claude CLI profile folder (usually .claude). A Claude desktop login does not necessarily " +
      "sign in this CLI profile: choose Sign in in the provider's menu to sign this profile in from a terminal.");
    expect(Resources.profileHintFor("copilot"))
      .toBe("Choose your Copilot CLI folder (usually the .copilot folder in your home directory). Copilot CLI keeps its own " +
      "sign-in: choose Sign in in the provider's menu to sign this profile in from a terminal.");
    expect(Resources.formatTerminalInstallTitle("Claude Code")).toBe("Install Claude Code");
    expect(Resources.formatTerminalSignInTitle("Work")).toBe("Sign in Work");
    expect(Resources.formatTerminalSignInTitle("x".repeat(192))).toBe(`Sign in ${"x".repeat(192)}`);
    expect(Resources.formatTerminalSignInTitle("x".repeat(193))).toBe(`Sign in ${"x".repeat(191)}…`);
    expect(Resources.formatTerminalSignInTitle(`${"x".repeat(190)}\u{1F600}x`)).toBe(`Sign in ${"x".repeat(190)}…`);
    expect(Resources.formatTerminalSignInTitle(`${"x".repeat(189)}\u{1F600}x`)).toBe(`Sign in ${"x".repeat(189)}\u{1F600}x`);
    expect(Resources.profileHintFor("grok")).toBe(
      "Choose your Grok home (usually the .grok folder in your home directory); Grok in TeamRun uses its settings, memory, rules, MCP servers and " +
        "sign-in, shared with your own Grok CLI, so signing in here replaces its sign-in and signing out signs it out too; another folder keeps a " +
        "sign-in of its own. TeamRun signs Grok in: after adding the provider, choose Sign in in its menu.");
    expect(Resources.profileHintFor("antigravity")).toBe(
      "Choose an empty folder for this Antigravity profile, such as a new folder under profiles/antigravity in TeamRun's data folder. " +
        "TeamRun runs Google's Antigravity CLI: your own agy when it is 1.5.28 or newer, else its own copy, which Install here puts in place. " +
        "The CLI keeps one sign-in in this computer's keychain, shared with your own agy, so TeamRun takes one Antigravity provider per computer. " +
        "After adding the provider, choose Sign in in its menu to sign in with Google.");
    expect(Resources.profileHintFor("cursor"))
      .toBe("Choose an empty folder for this Cursor profile, such as profiles/cursor/default in TeamRun's data folder; your own " +
      "Cursor setup stays separate. Cursor signs in in a terminal: after adding the provider, choose Sign in in its menu to run cursor-agent login for this profile. " +
      "Cursor in TeamRun also starts the MCP servers in your ~/.cursor/mcp.json, outside the profile; Cursor CLI 2026.11.22 has no setting to skip them.");
    expect(Resources.profileHintFor("cursor", true))
      .toBe("Choose an empty folder for this Cursor profile, such as profiles/cursor/default in TeamRun's data folder. " +
      "On this Mac, Cursor keeps its sign-in in the keychain, shared with your own Cursor CLI: signing in here replaces your Cursor CLI's sign-in, and signing " +
      "out signs it out too. Cursor signs in in a terminal: after adding the provider, choose Sign in in its menu to run cursor-agent login for this profile. " +
      "Cursor in TeamRun also starts the MCP servers in your ~/.cursor/mcp.json, outside the profile; Cursor CLI 2026.11.22 has no setting to skip them.");
    expect(Resources.profileHintFor("cursor", false, true))
      .toBe("Choose an empty folder for this Cursor profile, such as profiles/cursor/default in TeamRun's data " +
      "folder; your own Cursor setup stays separate. Cursor signs in in a terminal: after adding the provider, choose Sign in in its menu to run cursor-agent login " +
      "for this profile. Cursor in TeamRun also starts the MCP servers in your %USERPROFILE%\\.cursor\\mcp.json, outside the profile; Cursor CLI 2026.11.22 has no setting to skip them.");
    expect(Resources.profileHintFor("grok", true)).toBe(Resources.profileHintFor("grok"));
    expect(Resources.profileHintFor("grok", false, true)).toBe(Resources.profileHintFor("grok"));
    expect(Resources.profileHintFor("other")).toBe("Use the full path to the profile folder. Sign-in is managed by the provider's own application.");
    expect(Resources.profileHintFor("")).toBe("Choose a provider first; the hint then says where its profile folder usually is.");
  });

  it("writes a file's size in bytes, kilobytes or megabytes, with one decimal under ten, or in gigabytes with one decimal", () => {
    expect([0, 1023, 1536, 2048, 10650, 5 * 1024 * 1024, 15.6 * 1024 * 1024, 1024 ** 3, 22.44 * 1024 ** 3].map(t => Resources.formatFileSize(t)))
      .toEqual(["0 B", "1023 B", "1.5 KB", "2 KB", "10 KB", "5 MB", "16 MB", "1 GB", "22.4 GB"]);
  });

  it("asks about scratch files by name up to three of them, by count above, in the singular for one, and without a size it doesn't know", () => {
    expect([Resources.formatScratchMoveText(["a.txt"], "1 KB"), Resources.formatScratchMoveText(["a", "b", "c"], null),
      Resources.formatScratchMoveText(["a", "b", "c", "d"], "2 KB")].map(t => t.split(` to the ${Resources.trashName}`)[0]))
      .toEqual(["a.txt, 1 KB, goes", "a, b, and c go", "4 items, 2 KB, go"]);
    expect(Resources.formatScratchMoveText(["a.txt"], null)).toContain("where you can put it back. Its space");
    expect(Resources.formatScratchMoveAllText(1, "1 KB")).toContain(`The only item, 1 KB, goes to the ${Resources.trashName}, where you can put it back. Its space`);
    expect(Resources.formatScratchMoveAllText(7, "22.4 GB")).toBe(`All 7 items, 22.4 GB, go to the ${Resources.trashName}, where you can put them back. Their space comes free once `
      + `you empty the ${Resources.trashName}. The chat and its messages stay, but pictures its replies show from this folder no longer appear.`);
    expect([Resources.formatScratchTotal("1 KB", 1), Resources.formatScratchSummary(1, "1 KB"), Resources.formatScratchRefused(2, 3)])
      .toEqual(["1 KB in 1 chat", "1 item, 1 KB", `2 of 3 items couldn't be moved to the ${Resources.trashName} and are still here. Nothing was deleted.`]);
  });

  it("asks about files without a chat in the singular for one, and adds up only what there is", () => {
    expect([Resources.formatUnusedMoveTitle(1), Resources.formatUnusedMoveText(1, "3 KB")]).toEqual([`Move 1 file to the ${Resources.trashName}?`,
      `1 file, 3 KB, goes to the ${Resources.trashName}, where you can put it back. It may be all that is left of a chat.`]);
    expect([Resources.formatUnusedTotal(48, "1.2 GB", 0), Resources.formatUnusedTotal(1, "1 KB", 2048), Resources.formatUnusedTotal(0, "0 B", 2048)])
      .toEqual(["1.2 GB in 48 files", "1 KB in 1 file, 2 KB in checkpoints", "2 KB in checkpoints"]);
  });

  it("splits a file's name before its last dot into its stem and extension, and names it with its saved path in a tip", () => {
    expect(["report.final.pdf", "notes", ".env", "a."].map(t => [Resources.fileStemOf(t), Resources.fileExtensionOf(t)]))
      .toEqual([["report.final", ".pdf"], ["notes", ""], [".env", ""], ["a", "."]]);
    expect(Resources.formatAttachedFileTip("notes.txt", "D:/data/a1.txt")).toBe("notes.txt, saved as D:/data/a1.txt");
  });

  it("counts the messages and reminders that go on once a chat has a teammate, one alone in the singular, and says nothing when none wait", () => {
    expect([[1, 0], [0, 1], [2, 0], [1, 1], [0, 0]].map(([messages, reminders]) => Resources.formatGoesOnThen(Number(messages), Number(reminders)))).toEqual([
      "1 message goes on then.", "1 reminder goes on then.", "2 messages go on then.", "1 message and 1 reminder go on then.", null]);
  });

  it("names a teammate's open issues and pull requests, one alone in the singular, and what is still hidden or couldn't be read", () => {
    expect([[3, 8], [1, 1], [2, 0], [0, 1]].map(([issues, pullRequests]) => Resources.formatOpenWork(Number(issues), Number(pullRequests))))
      .toEqual(["3 issues · 8 pull requests", "1 issue · 1 pull request", "2 issues", "1 pull request"]);
    expect([[3, 0], [1, 1], [0, 2]].map(([issues, pullRequests]) => Resources.formatShowMoreWork(Number(issues), Number(pullRequests))))
      .toEqual(["Show 3 more issues", "Show 1 more pull request and 1 more issue", "Show 2 more pull requests"]);
    expect([Resources.formatTeammateCounts("Ada", 2, 3, 1, 0, true, true), Resources.formatTeammateCounts("Ada", 0, 0, 0, 0, false)])
      .toEqual(["Ada: 2 issues, 3 pull requests, 1 failing, some pull requests couldn't be read, some issues couldn't be read", "Ada"]);
  });

  it("finds the files a text names as code spans and as links' targets, in order, never a bare word or a parenthesis", () => {
    expect(Resources.fileTargetsIn("See `out/chart.png` and [the graph](old/graph.png), not chart.png or (notes.md), then `a b.txt`."))
      .toEqual(["out/chart.png", "old/graph.png", "a b.txt"]);
  });

  it("says how many rules a merge skips, and names each, those it can't check in one line", () => {
    const rules = [new MergeRule(MergeRuleKind.FailedCheck, "Linux"), new MergeRule(MergeRuleKind.RunningCheck, "macOS"),
      new MergeRule(MergeRuleKind.MissingCheck, "Windows"), new MergeRule(MergeRuleKind.MissingReview), new MergeRule(MergeRuleKind.ChangesRequested),
      new MergeRule(MergeRuleKind.OpenThreads), new MergeRule(MergeRuleKind.Behind), new MergeRule(MergeRuleKind.Other, "commit message pattern"),
      new MergeRule(MergeRuleKind.Other, "required reviewers"), new MergeRule(MergeRuleKind.Other)];

    expect(Resources.listActingRules(rules)).toEqual(["The check “Linux” failed", "The check “macOS” is still running", "The check “Windows” hasn't started",
      "An approving review is missing", "A reviewer asked for changes", "A conversation isn't resolved", "The branch is behind its base branch",
      "Rules TeamRun can't check: commit message pattern, required reviewers", "Another rule that GitHub doesn't name"]);
    expect(Resources.formatActingCannotMerge(Resources.listActingRules(rules, 1))).toBe("It can't merge yet: the check “Linux” failed and 8 more.");
    expect([[1, 0], [3, 0], [1, 1], [2, 2], [3, 2]].map(t => Resources.formatActingSkipped(t[0] ?? 0, t[1] ?? 0))).toEqual(["1 rule stands in the way.",
      "3 rules stand in the way.", "1 rule stands in the way. TeamRun can't check it.", "2 rules stand in the way. TeamRun can't check them.",
      "3 rules stand in the way. TeamRun can't check 2 of them."]);
  });

  it("names all that still goes on in a chat before it is archived, what goes on then, and what brings the chat back", () => {
    const goesOn = "The work goes on, and Archived chats shows when a reply ends.";

    expect(Resources.formatArchiveWork(new ChatWork(["Builder"], [], 0, null), null))
      .toBe(`Builder is still replying. ${goesOn} The chat comes back when a teammate needs you.`);
    expect(Resources.formatArchiveWork(new ChatWork(["Builder", "Mia"], [], 1, "t"), "4:00 PM"))
      .toBe("Builder and Mia are still replying, 1 background task is running, and a reminder is set for 4:00 PM. "
        + `${goesOn} The chat comes back when a teammate needs you or the reminder is due.`);
    expect(Resources.formatArchiveWork(new ChatWork([], [], 0, "t"), "4:00 PM")).toBe("A reminder is set for 4:00 PM. The chat comes back when the reminder is due.");
    expect(["Mia", "Mia,Builder"].map(t => Resources.formatArchiveWork(new ChatWork([], t.split(","), 0, null), null)))
      .toEqual(["Mia waits for your answer. The question stays open in the chat.", "Mia and Builder wait for your answer. The question stays open in the chat."]);
    expect(Resources.formatArchiveWork(new ChatWork([], [], 2, null), null)).toContain("2 background tasks are running.");
  });

  it("tells how long something goes on in its largest unit", () => {
    const minute = Resources.minuteMilliseconds;

    expect([-minute, 0, minute, 59 * minute, 60 * minute, 119 * minute, 23 * 60 * minute, 24 * 60 * minute, 50 * 60 * minute].map(t => Resources.formatAge(t)))
      .toEqual(["now", "now", "1 min", "59 min", "1 h", "1 h", "23 h", "1 d", "2 d"]);
  });
});
