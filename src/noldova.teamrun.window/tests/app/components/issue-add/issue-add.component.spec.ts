/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Component, signal, type WritableSignal } from "@angular/core";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { HostAccount, HostItem, HostItemList, HostReference, HostReferenceList, HostSignIn, ReferenceKind, ReferenceState } from "@noldova/git.hosting.protocol";
import { GitRemote, GitRepositoryScan, GitStatus, RemoteTransport, ScanEnd } from "@noldova/git.protocol";
import {
  ChatWrittenFolders, CreatedPullRequestList, ErrorCode, EventName, MethodName, PullRequestsMatch, TeammateIssueGiveParams, TeammateIssueList
} from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { IssueAddComponent } from "../../../../src/app/components/issue-add/issue-add.component";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { ChatPullRequests } from "../../../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { PushedPullRequests } from "../../../../src/app/services/pushed-pull-requests";
import { TeammateOpenIssues } from "../../../../src/app/services/teammate-open-issues";
import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PullRequestBatches } from "../../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../../fixtures/pull-request-samples.fixture";
import { PullRequestViewPage } from "../../../fixtures/pull-request-view-page.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { UnhandledRejections } from "../../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

@Component({
  imports: [IssueAddComponent],
  template: "@if (isOpen()) {<nol-teamrun-issue-add teammateId=\"t1\" [chatId]=\"chatId()\" (closed)=\"close()\" />}"
})
class AddHostComponent {
  public readonly isOpen: WritableSignal<boolean> = signal(true);
  public readonly chatId: WritableSignal<string | null> = signal(SampleData.conversation.id);
  public closes: number = 0;

  protected close(): void {
    this.closes++;
  }
}

describe("IssueAddComponent", () => {
  let context: FakeWindowPartContext;
  let page: PullRequestViewPage<AddHostComponent>;
  let given: string[];

  const field = (): HTMLInputElement => PartReads.inputOf(PartReads.one(page.element, "input"));
  const button = (): HTMLButtonElement => PartReads.buttonOf(PartReads.one(page.element, "button"));
  const failure = (): string | null => PartReads.text(page.element, "[role=alert]") ?? null;
  const addAsync = async (text: string): Promise<void> => {
    await userEvent.fill(field(), text);
    button().click();
  };
  const refusedAsync = async (text: string): Promise<string | null> => {
    await addAsync(text);
    await Wait.until(() => expect(failure()).not.toBeNull());
    return failure();
  };
  const closes = (): number => page.fixture.componentInstance.closes;
  const shutAsync = async (): Promise<void> => {
    page.fixture.componentInstance.isOpen.set(false);
    await Wait.until(() => expect(page.element.querySelector("input")).toBeNull());
  };
  const reopenAsync = async (): Promise<void> => {
    await shutAsync();
    ChatPullRequests.release(context);
    page.fixture.componentInstance.isOpen.set(true);
    await Wait.until(() => expect(document.activeElement).toBe(field()));
  };
  const statusOn = (branch: string | null): GitStatus => new GitStatus(branch, "a".repeat(40), null, [], false, "f", null,
    new GitRemote("origin", "github.com", "noldova-com/app", RemoteTransport.Https));
  const createdElsewhere = (): void => {
    context.answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList([PullRequestSamples.created(SampleData.conversation.id, "web", 5, "page")])
      .toJson());
  };
  const notices = (): readonly string[] => context.shownNotices(Resources.chatActionFailedNotice).map(t => `${t.title}: ${t.text ?? ""}`);

  beforeEach(async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    given = [];
    context = PullRequestBatches.serve(SampleData.createContext())
      .answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], []).toJson())
      .answer(MethodName.ChatWrittenFolders, () => new ChatWrittenFolders([]).toJson())
      .answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList([]).toJson())
      .answer(MethodName.TeammateIssueList, () => new TeammateIssueList([]).toJson())
      .answer(MethodName.TeammateIssueGive, t => {
        const { issue, teammateId } = TeammateIssueGiveParams.fromJson(t);
        given.push(`${issue} ${teammateId ?? ""}`);
        return null;
      })
      .answerModule("git.scanRepositories", () => new GitRepositoryScan(ScanEnd.Repository, ["D:\\work\\app"]).toJson())
      .answerModule("git.status", () => statusOn("feature").toJson())
      .answerModule("git-github.readSignIn", () => HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson())
      .answerModule("git-github.readRepositoryOrigin", PullRequestSamples.noFork)
      .answerModule("git-github.readPullRequestHeads", () => PullRequestSamples.heads("app", []).toJson())
      .answerModule("git-github.readReferences", t => new HostItemList(HostReferenceList.fromJson(t).references
        .map(u => PullRequestSamples.issue(u.repository, u.number))).toJson())
      .answerModule("git-github.readReference", t => {
        const { repository, number } = HostReference.fromJson(t);
        return number === 404 ? null : number === 8 ? PullRequestSamples.item(repository, number, ReferenceState.Open).toJson()
          : PullRequestSamples.issue(repository, number, number === 9 ? ReferenceState.ClosedDone : ReferenceState.Open).toJson();
      });
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
    page = await PullRequestViewPage.renderAsync(AddHostComponent, context);
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);
  });

  afterEach(() => {
    page.fixture.destroy();
    TeammateOpenIssues.release(context);
    ChatPullRequests.release(context);
    PushedPullRequests.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("takes the focus, and gives the issue of an address or a name with Add or Enter", async () => {
    expect([document.activeElement, field().placeholder, field().getAttribute("aria-label"), button().textContent.trim()])
      .toEqual([field(), "Issue number or address", "Issue", "Add"]);

    await addAsync("https://github.com/noldova-com/lib/issues/3?tab=1");
    await Wait.until(() => expect(closes()).toBe(1));
    page.fixture.componentInstance.isOpen.set(false);
    await Wait.until(() => expect(page.element.querySelector("input")).toBeNull());
    page.fixture.componentInstance.isOpen.set(true);
    await Wait.until(() => expect(document.activeElement).toBe(field()));
    await userEvent.fill(field(), "noldova-com/web#4");
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(closes()).toBe(2));

    expect(given).toEqual(["https://github.com/noldova-com/lib/issues/3 t1", "https://github.com/noldova-com/web/issues/4 t1"]);
  });

  it("reads a number as an issue of the chat's only repository", async () => {
    const list = ChatPullRequests.of(context).follow(SampleData.conversation.id);
    await Wait.until(() => expect(list().branches).toHaveLength(1));
    await addAsync("#12");

    await Wait.until(() => expect(given).toEqual(["https://github.com/noldova-com/app/issues/12 t1"]));
  });

  it("reads a number as an issue of a repository without a checked-out branch, and asks for the repository when the chat has another one", async () => {
    context.answerModule("git.status", () => statusOn(null).toJson());
    await reopenAsync();
    await addAsync("12");
    await Wait.until(() => expect(given).toEqual(["https://github.com/noldova-com/app/issues/12 t1"]));

    createdElsewhere();
    await reopenAsync();
    expect(await refusedAsync("13")).toBe("This chat works in several repositories, so name the issue's too, such as owner/repository#12.");
    expect(given).toHaveLength(1);
  });

  it("asks for the repository and says why when one of the chat's couldn't be read, instead of taking the other", async () => {
    createdElsewhere();
    context.answerModule("git.status", () => Promise.reject(PullRequestSamples.failure("The folder is locked.")));
    await reopenAsync();

    expect(await refusedAsync("12"))
      .toBe("Name the issue's repository too, such as owner/repository#12. Couldn't read the branch of D:\\work\\app: The folder is locked.");
    expect(given).toEqual([]);
  });

  it("gives an issue under GitHub's own name for it", async () => {
    context.answerModule("git-github.readReference", t => {
      const { owner, repository, number } = HostReference.fromJson(t);
      return new HostItem(new HostReference("git-github", owner, repository, number), ReferenceKind.Issue, ReferenceState.Open, "Fix the login page",
        `https://github.com/noldova-com/app/issues/${number}`, null, 1, null, 0, null).toJson();
    });

    await addAsync("Noldova-com/App#7");

    await Wait.until(() => expect(closes()).toBe(1));
    expect(given).toEqual(["https://github.com/noldova-com/app/issues/7 t1"]);
  });

  it("says who had the issue when Add was pressed, not who has it once the host has answered, and gives it at the next try", async () => {
    const lists = TeammateOpenIssues.of(context);
    let holder = "t2";
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList([PullRequestSamples.namedIssue(holder, "app", 7)]).toJson());
    const list = lists.follow("t1");
    await Wait.until(() => expect(lists.listed).toHaveLength(1));
    const answer = new DeferredResponse();
    const seen: (string | null | undefined)[] = [];
    context.answerModule("git-github.readReference", () => answer.promise)
      .answer(MethodName.TeammateIssueGive, t => {
        const { seenTeammateId } = TeammateIssueGiveParams.fromJson(t);
        seen.push(seenTeammateId);
        return seenTeammateId === holder ? null : Promise.reject(new RuntimeRequestException(ErrorCode.Conflict, "Bob got it in the meantime."));
      });
    await addAsync("noldova-com/app#7");
    holder = "t3";
    context.emit(EventName.TeammateIssuesChanged, null);
    await Wait.until(() => expect(lists.listed.map(t => t.teammateId)).toEqual(["t3"]));
    answer.resolve(PullRequestSamples.issue("app", 7).toJson());
    await Wait.until(() => expect(failure()).toBe("Bob got it in the meantime."));
    button().click();
    await Wait.until(() => expect(closes()).toBe(1));

    expect([seen, list().items]).toEqual([["t2", "t3"], []]);
  });

  it("asks for the repository when the chat has several, or none, or no chat is open", async () => {
    page.fixture.componentInstance.chatId.set(null);
    expect(await refusedAsync("12")).toBe("This chat has no GitHub repository yet, so name the issue's too, such as owner/repository#12.");

    context.answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList([PullRequestSamples.created(SampleData.conversation.id, "web", 5, "page")])
      .toJson());
    ChatPullRequests.release(context);
    page.fixture.componentInstance.isOpen.set(false);
    page.fixture.componentInstance.chatId.set(SampleData.conversation.id);
    await Wait.until(() => expect(page.element.querySelector("input")).toBeNull());
    page.fixture.componentInstance.isOpen.set(true);
    await Wait.until(() => expect(document.activeElement).toBe(field()));
    expect(await refusedAsync("12")).toBe("This chat works in several repositories, so name the issue's too, such as owner/repository#12.");
    expect(given).toEqual([]);
  });

  it("says why it doesn't give an issue, keeps the text and the focus, and drops the reason at the next letter", async () => {
    expect(await refusedAsync("the login page")).toBe("Write the issue's number, its address, or a name such as owner/repository#12.");
    expect([field().value, document.activeElement, field().getAttribute("aria-invalid"), field().getAttribute("aria-describedby")])
      .toEqual(["the login page", field(), "true", PartReads.one(page.element, "[role=alert]").id]);
    await userEvent.fill(field(), "noldova-com/app#404");
    await Wait.until(() => expect([failure(), field().getAttribute("aria-invalid")]).toEqual([null, null]));

    expect(await refusedAsync("noldova-com/app#404")).toBe("TeamRun can't find noldova-com/app#404 on GitHub, or your sign-in may not read it.");
    expect(await refusedAsync("noldova-com/app#8")).toBe("noldova-com/app#8 is a pull request, not an issue.");
    expect(await refusedAsync("noldova-com/app#9")).toBe("noldova-com/app#9 is closed already.");
    context.answerModule("git-github.readReference", () => Promise.reject(PullRequestSamples.failure("GitHub's rate limit is used up.")));
    expect(await refusedAsync("noldova-com/app#7")).toBe("GitHub's rate limit is used up.");
    expect([given, closes()]).toEqual([[], 0]);
  });

  it("does nothing without a text, and sends an issue once while Add is pressed again", async () => {
    button().click();
    expect([failure(), document.activeElement]).toEqual([null, field()]);
    const answer = new DeferredResponse();
    context.answerModule("git-github.readReference", () => answer.promise);
    await addAsync("noldova-com/app#7");
    PartReads.one(page.element, "form").dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }));
    answer.resolve(PullRequestSamples.issue("app", 7).toJson());

    await Wait.until(() => expect(closes()).toBe(1));
    expect([given, context.requestCount("git-github.readReference")]).toEqual([["https://github.com/noldova-com/app/issues/7 t1"], 1]);
  });

  it("lets an unexpected error through", async () => {
    const failures = UnhandledRejections.catch();
    onTestFinished(() => failures.stop());
    const fault = new RangeError("Not a read failure.");
    context.answerModule("git-github.readReference", () => Promise.reject(fault));

    await addAsync("noldova-com/app#7");

    await Wait.until(() => expect(failures.reasons).toEqual([fault]));
    expect(failure()).toBeNull();
  });

  it("closes on Escape without a word to what is around it", async () => {
    const pressed = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });

    field().dispatchEvent(pressed);

    expect([closes(), pressed.defaultPrevented]).toEqual([1, true]);
  });

  it("still gives the issue of a number when the field closes before the chat's repository is known", async () => {
    const status = new DeferredResponse();
    context.answerModule("git.status", () => status.promise);
    await reopenAsync();
    await addAsync("12");
    await shutAsync();
    expect(given).toEqual([]);

    status.resolve(statusOn("feature").toJson());

    await Wait.until(() => expect(given).toEqual(["https://github.com/noldova-com/app/issues/12 t1"]));
    expect([closes(), notices()]).toEqual([0, []]);
  });

  it("looks a waiting number up in the chat it was written for, whichever chat is open by then", async () => {
    const status = new DeferredResponse();
    context.answerModule("git.status", () => status.promise)
      .answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList([PullRequestSamples.created("c2", "web", 5, "page")]).toJson());
    await reopenAsync();
    await addAsync("12");
    const other = ChatPullRequests.of(context).follow("c2");
    page.fixture.componentInstance.chatId.set("c2");
    await Wait.until(() => expect([other().isPending, other().homes.map(t => t.path)]).toEqual([false, ["noldova-com/web"]]));
    expect(given).toEqual([]);

    status.resolve(statusOn("feature").toJson());

    await Wait.until(() => expect(closes()).toBe(1));
    expect(given).toEqual(["https://github.com/noldova-com/app/issues/12 t1"]);
  });

  it("still gives the issue when the field closes meanwhile, and says a refusal then in a notification", async () => {
    const answers = [new DeferredResponse(), new DeferredResponse()];
    let asked = 0;
    context.answerModule("git-github.readReference", () => Promise.resolve(answers[asked++]?.promise ?? null));
    await addAsync("noldova-com/app#7");
    page.fixture.componentInstance.isOpen.set(false);
    await Wait.until(() => expect(page.element.querySelector("input")).toBeNull());
    answers[0]?.resolve(PullRequestSamples.issue("app", 7).toJson());
    await Wait.until(() => expect(given).toHaveLength(1));
    page.fixture.componentInstance.isOpen.set(true);
    await Wait.until(() => expect(document.activeElement).toBe(field()));
    await addAsync("noldova-com/app#404");
    page.fixture.componentInstance.isOpen.set(false);
    await Wait.until(() => expect(page.element.querySelector("input")).toBeNull());
    answers[1]?.resolve(null);
    await Wait.until(() => expect(notices()).toEqual([`${Resources.chatActionTitles[ChatAction.GiveIssue] ?? ""}: `
      + "TeamRun can't find noldova-com/app#404 on GitHub, or your sign-in may not read it."]));
    page.fixture.componentInstance.isOpen.set(true);
    await Wait.until(() => expect(document.activeElement).toBe(field()));

    expect([given, closes(), failure()]).toEqual([["https://github.com/noldova-com/app/issues/7 t1"], 0, null]);
  });
});
