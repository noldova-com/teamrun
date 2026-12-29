/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IPermissionDetail, PermissionDetailKind, ToolFailureCode, ToolFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MethodName } from "@noldova/teamrun.protocol";
import { type ChangeSubjects, type ChangeView, Resources, RuntimePartException, type TeamRunChange, TeamRunChanges } from "@noldova/teamrun.runtime";

import { ChangeServices } from "../fixtures/change-services.fixture.js";

@TestClass
export class ChangeSubjectsTests {
  @TestMethod
  public async showsAProjectToForgetWithItsFolderAndChatsAndNothingForOneThatIsGone(): Promise<void> {
    const subjects = new ChangeServices().createSubjects();
    const forget = ChangeSubjectsTests.changeOf(MethodName.ProjectForget);

    const view = await subjects.viewOfAsync(forget, { [Resources.projectIdField]: "p1" });
    const gone = await subjects.viewOfAsync(forget, { [Resources.projectIdField]: "p9" });

    Assert.areEqual(JSON.stringify(["p1", Resources.formatForgetProjectRequest("Site", 2), JSON.stringify(["Site", "/work/site", 2])]),
      JSON.stringify([view?.subject, view?.title, view?.state]));
    Assert.areEqual(JSON.stringify([[Resources.projectLabel, "Site"], [Resources.folderLabel, "/work/site"], [Resources.chatsLabel, "2"]]),
      JSON.stringify(ChangeSubjectsTests.pairsOf(view)));
    Assert.isNull(gone);
  }

  @TestMethod
  public async refusesToShowAChangeThatAsksNoQuestion(): Promise<void> {
    const subjects = new ChangeServices().createSubjects();

    const failure = await Assert.throwsAsync(() => subjects.viewOfAsync(ChangeSubjectsTests.changeOf(MethodName.ChatRename), { [Resources.chatIdField]: "c1" }),
      RuntimePartException);

    Assert.areEqual(Resources.formatNoChangeView(MethodName.ChatRename), failure.message);
  }

  @TestMethod
  public async showsAFolderOnAnyShareOnWindowsWithoutLookingAtItWhenTheCallersChatIsUnnamedOrGone(): Promise<void> {
    const services = new ChangeServices();
    services.platform = "win32";
    const add = ChangeSubjectsTests.changeOf(MethodName.ChatFolderAdd);
    const payload = { [Resources.chatIdField]: "c5", [Resources.folderField]: "\\\\far\\share\\plans" };

    const unnamed = await services.createSubjects().viewOfAsync(add, payload);
    const gone = await services.createSubjects().viewOfAsync(add, payload, "c99");

    for (const view of [unnamed, gone])
      Assert.areEqual(JSON.stringify([[Resources.chatLabel, "Scratch"], [Resources.folderLabel, "\\\\far\\share\\plans"]]),
        JSON.stringify(ChangeSubjectsTests.pairsOf(view)));
    Assert.areEqual(0, services.checkedFolders.length);
  }

  @TestMethod
  public async showsANewTeammateWithTheContextWindowOnlyWhenOneIsGivenAndNothingForAnUnknownProvider(): Promise<void> {
    const subjects = new ChangeServices().createSubjects();
    const create = ChangeSubjectsTests.changeOf(MethodName.TeammateCreate);

    const sized = await subjects.viewOfAsync(create, create.payloadOf({ [Resources.nameArgument]: "Cy", [Resources.providerIdArgument]: "v2",
      [Resources.contextWindowArgument]: 200_000 }));
    const plain = await subjects.viewOfAsync(create, create.payloadOf({ [Resources.nameArgument]: "Di", [Resources.providerIdArgument]: "v1" }));
    const unknown = await subjects.viewOfAsync(create, create.payloadOf({ [Resources.nameArgument]: "Ed", [Resources.providerIdArgument]: "v9" }));

    Assert.areEqual(Resources.formatCreateTeammateRequest("Cy"), sized?.title);
    Assert.areEqual(JSON.stringify([[Resources.nameLabel, "Cy"], [Resources.providerLabel, "Codex"],
      [Resources.contextWindowLabel, Resources.formatContextWindowTokens(200_000)]]), JSON.stringify(ChangeSubjectsTests.pairsOf(sized)));
    Assert.areEqual(JSON.stringify([[Resources.nameLabel, "Di"], [Resources.providerLabel, "Claude"]]), JSON.stringify(ChangeSubjectsTests.pairsOf(plain)));
    Assert.isNull(unknown);
  }

  @TestMethod
  public async showsATeammatesChangeMarkingWhatChangesAsTheAgentsTextAndNothingForAnUnknownNewProvider(): Promise<void> {
    const subjects = new ChangeServices().createSubjects();
    const update = ChangeSubjectsTests.changeOf(MethodName.TeammateUpdate);

    const view = await subjects.viewOfAsync(update, update.payloadOf({ [Resources.teammateIdArgument]: "t1", [Resources.modelArgument]: "m2",
      [Resources.contextWindowArgument]: 200_000 }));
    const unknown = await subjects.viewOfAsync(update, update.payloadOf({ [Resources.teammateIdArgument]: "t1", [Resources.providerIdArgument]: "v9" }));

    Assert.areEqual(Resources.formatUpdateTeammateRequest("Ada"), view?.title);
    Assert.areEqual(JSON.stringify([
      [Resources.teammateLabel, "Ada", PermissionDetailKind.Text],
      [Resources.nameLabel, "Ada", PermissionDetailKind.Text],
      [Resources.roleLabel, "Reviewer", PermissionDetailKind.Text],
      [Resources.providerLabel, "Claude", PermissionDetailKind.Text],
      [Resources.modelLabel, "m2", PermissionDetailKind.AgentText],
      [Resources.effortLabel, "high", PermissionDetailKind.Text],
      [Resources.contextWindowLabel, Resources.formatContextWindowTokens(200_000), PermissionDetailKind.AgentText]
    ]), JSON.stringify(view?.details.map(t => [t.label, t.value, t.kind])));
    Assert.isNull(unknown);
  }

  @TestMethod
  public async showsTheModelServerAChangeSendsATeammatesChatsToAndRefusesItOnceTheAddressMoves(): Promise<void> {
    const services = new ChangeServices();
    const subjects = services.createSubjects();
    const create = ChangeSubjectsTests.changeOf(MethodName.TeammateCreate);
    const update = ChangeSubjectsTests.changeOf(MethodName.TeammateUpdate);
    const createPayload = create.payloadOf({ [Resources.nameArgument]: "Cy", [Resources.providerIdArgument]: "v3" });
    const updatePayload = update.payloadOf({ [Resources.teammateIdArgument]: "t1", [Resources.providerIdArgument]: "v3" });

    const created = await subjects.viewOfAsync(create, createPayload);
    const moved = await subjects.viewOfAsync(update, updatePayload);
    services.providers[2] = ChangeServices.providerOf("v3", "ollama", "Ollama", "http://192.168.1.30:11434");
    const createdAgain = await subjects.viewOfAsync(create, createPayload);
    const movedAgain = await subjects.viewOfAsync(update, updatePayload);

    Assert.areEqual(JSON.stringify([[Resources.nameLabel, "Cy"], [Resources.providerLabel, "Ollama"], [Resources.serverLabel, "http://192.168.1.20:11434"]]),
      JSON.stringify(ChangeSubjectsTests.pairsOf(created)));
    Assert.isTrue(JSON.stringify(moved?.details.map(t => [t.label, t.value, t.kind]))
      .includes(JSON.stringify([Resources.serverLabel, "http://192.168.1.20:11434", PermissionDetailKind.Code])));
    Assert.areNotEqual(created?.state, createdAgain?.state);
    Assert.areNotEqual(moved?.state, movedAgain?.state);
  }

  @TestMethod
  public async showsThatTheModeComesAlongToAnotherKindAsTheClosestAndNoModeLineOnTheSameKindOrWithoutAMode(): Promise<void> {
    const services = new ChangeServices();
    services.providers.push(ChangeServices.providerOf("v8", "claude", "Second account", null));
    const subjects = services.createSubjects();

    const moved = await ChangeSubjectsTests.modeLinesOfMoveAsync(subjects, "t1", "v2");
    const kept = await ChangeSubjectsTests.modeLinesOfMoveAsync(subjects, "t1", "v1");
    const account = await ChangeSubjectsTests.modeLinesOfMoveAsync(subjects, "t1", "v8");
    const plain = await ChangeSubjectsTests.modeLinesOfMoveAsync(subjects, "t2", "v2");

    Assert.areEqual(
      JSON.stringify([[Resources.modeLabel, Resources.closestModeValue, PermissionDetailKind.AgentText]]),
      JSON.stringify(moved.map(t => [t.label, t.value, t.kind]))
    );
    Assert.areEqual(JSON.stringify(["Permission mode", "the closest that allows no more"]), JSON.stringify([Resources.modeLabel, Resources.closestModeValue]));
    Assert.areEqual("[[],[],[]]", JSON.stringify([kept, account, plain]));
  }

  @TestMethod
  public async showsWhoMovesToWhichAccountAndNothingForAnUnknownTeammateChatOrProvider(): Promise<void> {
    const subjects = new ChangeServices().createSubjects();

    const both = await ChangeSubjectsTests.moveViewOfAsync(subjects, { [Resources.teammateIdsArgument]: ["t1", "t2"], [Resources.providerIdArgument]: "v2" });
    const everyone = await ChangeSubjectsTests.moveViewOfAsync(subjects,
      { [Resources.chatIdArgument]: "c1", [Resources.providerIdArgument]: "v3", [Resources.modelArgument]: "m2" });
    const missing = [
      await ChangeSubjectsTests.moveViewOfAsync(subjects, { [Resources.teammateIdsArgument]: ["t1", "t9"], [Resources.providerIdArgument]: "v2" }),
      await ChangeSubjectsTests.moveViewOfAsync(subjects, { [Resources.chatIdArgument]: "c9", [Resources.providerIdArgument]: "v2" }),
      await ChangeSubjectsTests.moveViewOfAsync(subjects, { [Resources.teammateIdsArgument]: ["t1"], [Resources.providerIdArgument]: "v9" })];
    const nobody = await Assert.throwsAsync(
      () => ChangeSubjectsTests.moveViewOfAsync(subjects, { [Resources.providerIdArgument]: "v2" }), ToolFailureException);

    Assert.areEqual("Move 2 teammates to Codex", both?.title);
    Assert.areEqual(JSON.stringify([[Resources.teammatesLabel, "Ada, Bo"], [Resources.providerLabel, "Codex"]]),
      JSON.stringify(ChangeSubjectsTests.pairsOf(both)));
    Assert.areEqual("Move Ada to Ollama", everyone?.title);
    Assert.areEqual(JSON.stringify([[Resources.teammateLabel, "Ada"], [Resources.chatLabel, "Release"], [Resources.providerLabel, "Ollama"],
      [Resources.serverLabel, "http://192.168.1.20:11434"], [Resources.modelLabel, "m2"]]), JSON.stringify(ChangeSubjectsTests.pairsOf(everyone)));
    Assert.isTrue(missing.every(t => Object.isNull(t)));
    Assert.areEqual(ToolFailureCode.Refused, nobody.failure.code);
  }

  @TestMethod
  public async clearsWhatAProviderOrModelChangeLeavesBehindAndNothingForAnyOtherChange(): Promise<void> {
    const subjects = new ChangeServices().createSubjects();
    const update = ChangeSubjectsTests.changeOf(MethodName.TeammateUpdate);

    const provider = await subjects.clearedOfAsync(update, { [Resources.teammateIdArgument]: "t1", [Resources.providerIdArgument]: "v2" });
    const named = await subjects.clearedOfAsync(update, { [Resources.teammateIdArgument]: "t1", [Resources.nameArgument]: "Ada Lovelace" });
    const own = await subjects.clearedOfAsync(update, { [Resources.teammateIdArgument]: "t1", [Resources.providerIdArgument]: "v1" });
    const ownModel = await subjects.clearedOfAsync(update,
      { [Resources.teammateIdArgument]: "t1", [Resources.providerIdArgument]: "v1", [Resources.modelArgument]: "m2" });
    const other = await subjects.clearedOfAsync(ChangeSubjectsTests.changeOf(MethodName.TeammateCreate), { [Resources.providerIdArgument]: "v2" });

    Assert.areEqual(JSON.stringify({ [Resources.speedField]: null, [Resources.contextWindowField]: null,
      [Resources.expectedProviderIdField]: "v1" }), JSON.stringify(provider));
    Assert.areEqual("{}", JSON.stringify(named));
    Assert.areEqual(JSON.stringify({ [Resources.expectedProviderIdField]: "v1" }), JSON.stringify(own));
    Assert.areEqual(JSON.stringify({ [Resources.speedField]: null, [Resources.expectedProviderIdField]: "v1" }), JSON.stringify(ownModel));
    Assert.areEqual("{}", JSON.stringify(other));
  }

  @TestMethod
  public async namesTheTeammateOfAChatWithoutAPlaceAndRefusesAnIncompletePlace(): Promise<void> {
    const subjects = new ChangeServices().createSubjects();

    const unplaced = await subjects.placedAsync({ [Resources.titleField]: "Plans", [Resources.placeTeammateIdField]: "t2" }, "t1");
    const incomplete = await Assert.throwsAsync(() => subjects.placedAsync({ [Resources.departmentIdField]: "d1" }, "t1"), ToolFailureException);

    Assert.areEqual(JSON.stringify({ [Resources.titleField]: "Plans", [Resources.teammateIdField]: "t2" }), JSON.stringify(unplaced));
    Assert.areEqual(JSON.stringify([ToolFailureCode.Refused, Resources.placeIncomplete]), JSON.stringify([incomplete.failure.code, incomplete.failure.message]));
  }

  private static async modeLinesOfMoveAsync(subjects: ChangeSubjects, teammateId: string, providerId: string): Promise<readonly IPermissionDetail[]> {
    const update = ChangeSubjectsTests.changeOf(MethodName.TeammateUpdate);
    const input = { [Resources.teammateIdArgument]: teammateId, [Resources.providerIdArgument]: providerId };
    const view = await subjects.viewOfAsync(update, update.payloadOf(input, await subjects.clearedOfAsync(update, input)));
    Assert.isNotNull(view);
    return view.details.filter(t => t.label === Resources.modeLabel);
  }

  private static moveViewOfAsync(subjects: ChangeSubjects, input: JsonObject): Promise<ChangeView | null> {
    const move = ChangeSubjectsTests.changeOf(MethodName.TeammateMoveTo);
    return subjects.viewOfAsync(move, move.payloadOf(input));
  }

  private static changeOf(method: MethodName): TeamRunChange {
    const change = TeamRunChanges.all.find(t => t.method === method);
    Assert.isDefined(change);
    return change;
  }

  private static pairsOf(view: ChangeView | null): readonly (readonly unknown[])[] {
    return (view?.details ?? []).map(t => [t.label, t.value]);
  }
}
