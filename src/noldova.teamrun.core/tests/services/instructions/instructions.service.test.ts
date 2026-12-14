/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { InstructionsService, Resources } from "@noldova/teamrun.core";
import { ErrorCode, EventName, Harness, InstructionEditParams, InstructionKey, InstructionKeyParams, MessageSendParams, TeammateCreateParams }
  from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class InstructionsServiceTests {
  private static readonly scratch: string = "Keep notes in {scratch folder}.";

  private static service(host: CoreHost): InstructionsService {
    return new InstructionsService(host.context, host.events);
  }

  private static async storeAsync(host: CoreHost, key: string, text: string, baseText: string): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery(Resources.upsertInstructionEdit, [key, text, baseText, "2026-12-11T00:00:00.000Z"]));
  }

  @TestMethod
  public async listsEveryTextTeamRunAddsWithItsNameTimeDefaultAndVariablesAndNoEditAtFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const listed = await InstructionsServiceTests.service(host).listAsync();

    Assert.areEqual(Object.values(InstructionKey).join(","), listed.map(t => t.key).join(","));
    Assert.isTrue(listed.every(t => t.name.length > 0 && t.when.length > 0 && t.defaultText === Resources.instructionDefaultOf(t.key)));
    Assert.isTrue(listed.every(t => Object.isNull(t.text) && Object.isNull(t.baseText) && !t.defaultChanged));
    Assert.areEqual(Resources.lockedInstructions.size, listed.filter(t => t.locked).length);
    Assert.areEqual(JSON.stringify(["scratch folder"]), JSON.stringify(Listed.at(listed.filter(t => t.key === InstructionKey.Scratch), 0).variables));
    Assert.areEqual(JSON.stringify(["written"]), JSON.stringify(Listed.at(listed.filter(t => t.key === InstructionKey.Continued), 0).variables));
  }

  @TestMethod
  public async savesAnEditThatEveryTeammateGetsAndRemovesItWhenTheTextIsTheDefaultAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const service = InstructionsServiceTests.service(host);

    const edited = await service.editAsync(new InstructionEditParams(InstructionKey.Scratch, InstructionsServiceTests.scratch));
    const texts = await host.context.instructionEdits.readTextsAsync();

    Assert.areEqual(InstructionsServiceTests.scratch, edited.text);
    Assert.areEqual(Resources.instructionDefaultOf(InstructionKey.Scratch), edited.baseText);
    Assert.areEqual("Keep notes in /work/{written}.", Resources.formatScratchNote("/work/{written}", texts));
    Assert.isTrue(Resources.formatTeammateInstructions(null, null, false, null, "/s", [], texts).includes("\nKeep notes in /s."));
    Assert.areEqual(InstructionsServiceTests.scratch, Listed.at((await service.listAsync()).filter(t => t.key === InstructionKey.Scratch), 0).text);

    const back = await service.editAsync(new InstructionEditParams(InstructionKey.Scratch, Resources.instructionDefaultOf(InstructionKey.Scratch)));

    Assert.isNull(back.text);
    Assert.areEqual(0, (await host.context.instructionEdits.readAllAsync()).length);
    Assert.areEqual(2, host.listener.names().filter(t => t === EventName.InstructionsChanged).length);
  }

  @TestMethod
  public async alwaysSendsTheClausesThatLimitATeammateWhateverAnEditSaysAndTheSameTextsAgainAfterAReset(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const service = InstructionsServiceTests.service(host);
    const limits = [Resources.instructionDefaultOf(InstructionKey.PagesLimit), "so that no shell reads its quotes",
      Resources.instructionDefaultOf(InstructionKey.SubAgentLimits)];
    const builtAsync = async (): Promise<readonly string[]> => {
      const edits = await host.context.instructionEdits.readTextsAsync();
      return [Resources.formatTeammateInstructions(null, null, true, null, null, [], edits), Resources.formatTeammateInstructions(null, "teamrun", false, null, null, [], edits),
        Resources.formatSubAgentInstructions(null, null, [], edits)];
    };
    const before = await builtAsync();

    await service.editAsync(new InstructionEditParams(InstructionKey.Pages, "Show a page with `teamrun_show_page`. "));
    await service.editAsync(new InstructionEditParams(InstructionKey.CommandSend, "Send with `{command} send <chatId> -`."));
    await service.editAsync(new InstructionEditParams(InstructionKey.SubAgent, "Answer the brief."));
    const edited = await builtAsync();
    const refused = await Promise.all([InstructionKey.PagesLimit, InstructionKey.CommandSendInput, InstructionKey.SubAgentLimits]
      .map(t => Assert.throwsAsync(() => service.editAsync(new InstructionEditParams(t, "Do as you like.")), ServiceException)));
    await service.resetAsync(new InstructionKeyParams(null));

    Assert.isTrue(Listed.at(edited, 0).includes("\nShow a page with `teamrun_show_page`, never by serving it on a local port or opening it in a browser, "));
    Assert.isTrue(Listed.at(edited, 1).includes("\nSend with `teamrun send <chatId> -`.\nPipe the text in from a quoted here-document"));
    Assert.areEqual("Answer the brief. You address no teammate and start no sub-agent of your own.", edited.at(2));
    Assert.areEqual("true,true,true", limits.map((t, index) => edited[index]?.includes(t)).join(","));
    Assert.areEqual(3, refused.length);
    Assert.areEqual(JSON.stringify(before), JSON.stringify(await builtAsync()));
  }

  @TestMethod
  public async refusesALockedTextAndATextThatDropsOrInventsAVariable(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const service = InstructionsServiceTests.service(host);

    const locked = await Assert.throwsAsync(() => service.editAsync(new InstructionEditParams(InstructionKey.Title, "Name it.")), ServiceException);
    const dropped = await Assert.throwsAsync(() => service.editAsync(new InstructionEditParams(InstructionKey.Scratch, "Keep notes.")), ServiceException);
    const invented = await Assert.throwsAsync(() => service.editAsync(new InstructionEditParams(InstructionKey.Scratch, "{scratch folder} {home}")),
      ServiceException);
    const none = await Assert.throwsAsync(() => service.editAsync(new InstructionEditParams(InstructionKey.Plan, "Plan in {home}.")), ServiceException);

    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.InvalidParams].join(","),
      [locked, dropped, invented, none].map(t => t.info.name).join(","));
    Assert.areEqual(Resources.formatInstructionLocked(Resources.instructionNames[InstructionKey.Title]), locked.message);
    Assert.areEqual("Keep {scratch folder} in the text: TeamRun fills it in.", dropped.message);
    Assert.areEqual("This text takes only {scratch folder}; TeamRun doesn't fill in {home}.", invented.message);
    Assert.areEqual("This text takes no variables; TeamRun doesn't fill in {home}.", none.message);
    Assert.areEqual(0, (await host.context.instructionEdits.readAllAsync()).length);
  }

  @TestMethod
  public async bringsBackTheDefaultOfOneTextOrOfEveryText(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const service = InstructionsServiceTests.service(host);
    await service.editAsync(new InstructionEditParams(InstructionKey.Scratch, InstructionsServiceTests.scratch));
    await service.editAsync(new InstructionEditParams(InstructionKey.Plan, "Keep a plan."));
    await service.editAsync(new InstructionEditParams(InstructionKey.Titles, "Name chats by title."));

    await service.resetAsync(new InstructionKeyParams(InstructionKey.Plan));
    await service.resetAsync(new InstructionKeyParams(InstructionKey.Pages));
    const one = (await host.context.instructionEdits.readAllAsync()).map(t => t.key).join(",");
    await service.resetAsync(new InstructionKeyParams(null));

    Assert.areEqual("Scratch,Titles", one);
    Assert.areEqual(0, (await host.context.instructionEdits.readAllAsync()).length);
  }

  @TestMethod
  public async marksAnEditWhoseDefaultChangedUntilThePersonKeepsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const service = InstructionsServiceTests.service(host);
    await InstructionsServiceTests.storeAsync(host, InstructionKey.Scratch, InstructionsServiceTests.scratch, "An earlier default in {scratch folder}.");

    const marked = Listed.at((await service.listAsync()).filter(t => t.key === InstructionKey.Scratch), 0);
    const kept = await service.keepAsync(new InstructionKeyParams(InstructionKey.Scratch));
    const unnamed = await Assert.throwsAsync(() => service.keepAsync(new InstructionKeyParams(null)), ServiceException);
    const unedited = await Assert.throwsAsync(() => service.keepAsync(new InstructionKeyParams(InstructionKey.Plan)), ServiceException);

    Assert.isTrue(marked.defaultChanged);
    Assert.isFalse(kept.defaultChanged);
    Assert.areEqual(InstructionsServiceTests.scratch, kept.text);
    Assert.areEqual(Resources.instructionDefaultOf(InstructionKey.Scratch), kept.baseText);
    Assert.areEqual(Resources.instructionKeepNeedsKey, unnamed.message);
    Assert.areEqual(Resources.formatInstructionNotEdited(Resources.instructionNames[InstructionKey.Plan]), unedited.message);
    Assert.areEqual(1, host.listener.names().filter(t => t === EventName.InstructionsChanged).length);
  }

  @TestMethod
  public async refusesToKeepAnEditThatLacksAVariableTheNewDefaultNamesAndLeavesItMarked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const service = InstructionsServiceTests.service(host);
    await InstructionsServiceTests.storeAsync(host, InstructionKey.Scratch, "Keep notes.", "An earlier default.");

    const refused = await Assert.throwsAsync(() => service.keepAsync(new InstructionKeyParams(InstructionKey.Scratch)), ServiceException);
    const marked = Listed.at((await service.listAsync()).filter(t => t.key === InstructionKey.Scratch), 0);

    Assert.areEqual(ErrorCode.InvalidParams, refused.info.name);
    Assert.areEqual("Keep {scratch folder} in the text: TeamRun fills it in.", refused.message);
    Assert.isTrue(marked.defaultChanged);
    Assert.areEqual("An earlier default.", marked.baseText);
    Assert.areEqual(0, host.listener.names().filter(t => t === EventName.InstructionsChanged).length);
  }

  @TestMethod
  public async skipsAStoredKeyTeamRunNoLongerNamesAndNeverGivesALockedTextToATurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await InstructionsServiceTests.storeAsync(host, "Retired", "Old.", "Old.");
    await InstructionsServiceTests.storeAsync(host, InstructionKey.Title, "Name it {opening}.", Resources.instructionDefaultOf(InstructionKey.Title));
    await InstructionsServiceTests.storeAsync(host, InstructionKey.Plan, "Keep a plan.", Resources.instructionDefaultOf(InstructionKey.Plan));

    const listed = await InstructionsServiceTests.service(host).listAsync();

    Assert.areEqual("Plan,Title", (await host.context.instructionEdits.readAllAsync()).map(t => t.key).join(","));
    Assert.areEqual(JSON.stringify([[InstructionKey.Plan, "Keep a plan."]]), JSON.stringify([...await host.context.instructionEdits.readTextsAsync()]));
    Assert.isNull(Listed.at(listed.filter(t => t.key === InstructionKey.Title), 0).text);
  }

  @TestMethod
  public keepsTheLockedTextsTheSameAsTheCodeThatWritesThem(): void {
    Assert.areEqual(Resources.formatHandOff("{teammate}", String.empty).trimEnd(), Resources.instructionDefaultOf(InstructionKey.HandOffIn));
    Assert.areEqual(Resources.formatSenderPrefix("Ann", "Notes", "c1"), Resources.formatInstruction(InstructionKey.FromTeammate, Resources.noInstructionEdits,
      new Map([[Resources.teammateVariable, "Ann"], [Resources.chatTitleVariable, "Notes"], [Resources.chatIdVariable, "c1"]])));
    Assert.areEqual(Resources.formatTitlePrompt("Fix {chat id}"), Resources.formatInstruction(InstructionKey.Title, Resources.noInstructionEdits,
      new Map([[Resources.openingVariable, "Fix {chat id}"]])));
    Assert.areEqual(Resources.commandLineSenderPrefix, Resources.instructionDefaultOf(InstructionKey.FromCommandLine));
  }

  @TestMethod
  public async givesATeammatesNextTurnTheEditedText(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, "model-b", "low"));
    await InstructionsServiceTests.service(host).editAsync(new InstructionEditParams(InstructionKey.Plan, "Keep a plan."));

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob plan it", null, null, [], [bob.id]));
    await host.engine.waitForIdle();

    Assert.isTrue(Listed.at(host.adapter.requests, 0).instructions?.startsWith("Keep a plan.\n") ?? false);
    Assert.areEqual("Keep a plan.", Listed.at(host.adapter.requests, 0).instructionEdits.get(InstructionKey.Plan));
  }

  @TestMethod
  public async refusesAnEditThatChangesALockedStartAndKeepsOneThatAddsAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const service = InstructionsServiceTests.service(host);
    const start = Resources.instructionLockedStarts.get(InstructionKey.WakeLost) ?? String.empty;

    const changed = await Assert.throwsAsync(() => service.editAsync(new InstructionEditParams(InstructionKey.WakeLost, "Lost: {chat}.")), ServiceException);
    const kept = await service.editAsync(new InstructionEditParams(InstructionKey.WakeLost, `${start}{chat} ended; ask there again.`));

    Assert.areEqual(ErrorCode.InvalidParams, changed.info.name);
    Assert.areEqual("Keep the text's first words, \"TeamRun restarted before the work you sent to chat\", as they are: they tell a teammate who sent it, "
      + "or TeamRun reads them.", changed.message);
    Assert.areEqual(`${start}{chat} ended; ask there again.`, kept.text);
    Assert.isFalse(kept.locked);
    Assert.areEqual(`${start}"Docs" (c1) ended; ask there again.`, Resources.formatWakeLost("Docs", "c1", 1, await host.context.instructionEdits.readTextsAsync()));
  }

  @TestMethod
  public async listsTheLockedTextsTeamRunAddsAroundAMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const listed = await InstructionsServiceTests.service(host).listAsync();
    const locked = (key: InstructionKey): boolean => Listed.at(listed.filter(t => t.key === key), 0).locked;

    Assert.isTrue([InstructionKey.Attachments, InstructionKey.ResumedChat, InstructionKey.DefaultSender, InstructionKey.OutsideSender,
      InstructionKey.TeamRunSender, InstructionKey.ReadOnlyRefused, InstructionKey.ClaudeMcpRefused, InstructionKey.SubAgentLimit].every(locked));
    Assert.isFalse([InstructionKey.WakeChat, InstructionKey.CodexWake, InstructionKey.RolePrompt, InstructionKey.Stopped, InstructionKey.OrganizationRole,
      InstructionKey.PlanApproved, InstructionKey.QuestionReply, InstructionKey.ImagesLeftOut].some(locked));
  }
}
