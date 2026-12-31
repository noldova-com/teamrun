/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { CommandRun, NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import type { NotificationHandle } from "@noldova/desktop.runtime";
import { type IEventListener, Resources as CoreResources } from "@noldova/teamrun.core";
import { type Automation, type AutomationRun, AutomationsPayload, type Event, EventName, Message } from "@noldova/teamrun.protocol";

import type { INotificationContext } from "../interfaces/i-notification-context.js";
import type { IShownChats } from "../interfaces/i-shown-chats.js";
import { WaitingRunNotice } from "../models/waiting-run-notice.js";
import { Resources } from "../resources.js";

export class AutomationNotices implements IEventListener, Disposable {
  private readonly context: INotificationContext;
  private readonly windows: IShownChats;
  private readonly off: Map<string, NotificationHandle> = new Map();
  private readonly runs: Map<string, WaitingRunNotice> = new Map();
  private readonly stopShown: () => void;
  private working: ReadonlySet<string>;

  public constructor(context: INotificationContext, windows: IShownChats, automations: readonly Automation[]) {
    this.context = context;
    this.windows = windows;
    this.stopShown = windows.onShown(t => this.runs.forEach(u => u.dismissIn(t)));
    this.working = AutomationNotices.workingOf(automations);
  }

  public onEvent(event: Event): void {
    if (event.name === EventName.MessageUpdated && this.runs.size > 0)
      this.followReply(Message.fromJson(event.payload));
    if (event.name !== EventName.AutomationsChanged)
      return;
    const { automations, runs } = AutomationsPayload.fromJson(event.payload);
    this.showOff(automations.filter(t => !t.isOn && !Object.isNull(t.note)));
    this.working = AutomationNotices.workingOf(automations);
    this.followRuns(runs.filter(t => t.isOpen));
  }

  public [Symbol.dispose](): void {
    this.stopShown();
    this.off.forEach(t => t.dismiss());
    this.off.clear();
    this.runs.forEach(t => t.dismiss());
    this.runs.clear();
  }

  private static workingOf(automations: readonly Automation[]): ReadonlySet<string> {
    return new Set(automations.filter(t => t.isOn).map(t => t.id));
  }

  private showOff(automations: readonly Automation[]): void {
    const ids = new Set(automations.map(t => t.id));
    for (const [id, handle] of this.off)
      if (!ids.has(id)) {
        handle.dismiss();
        this.off.delete(id);
      }
    for (const { id, rule, note } of automations.filter(t => this.working.has(t.id))) {
      const handle = this.show(this.postOf(Resources.automationOffNotice, id, Resources.formatAutomationOff(rule.name), note, NotificationSeverity.Error,
        new CommandRun(this.nameOf(Resources.showAutomationsCommand), { [Resources.automationIdArgument]: id })));
      if (!Object.isNull(handle))
        this.off.set(id, handle);
    }
  }

  private followRuns(runs: readonly AutomationRun[]): void {
    const ids = new Set(runs.map(t => t.id));
    for (const [id, notice] of this.runs)
      if (!ids.has(id)) {
        notice.dismiss();
        this.runs.delete(id);
      }
    for (const run of runs)
      if (!Object.isNull(run.chatId)) {
        const notice = this.runs.get(run.id) ?? new WaitingRunNotice(run.chatId, run.replyId, () => this.showWaiting(run));
        this.runs.set(run.id, notice);
        notice.follow(run);
      }
  }

  private followReply(message: Message): void {
    this.runs.forEach(t => t.followReply(message));
  }

  private showWaiting({ id, name, chatId }: AutomationRun): NotificationHandle | null {
    return Object.isNull(chatId) || this.windows.isShown(chatId) ? null
      : this.show(this.postOf(Resources.automationWaitsNotice, id, Resources.formatAutomationWaits(name), Resources.automationWaitsText,
        NotificationSeverity.Warning, new CommandRun(this.nameOf(Resources.openChatCommand), { [Resources.openChatIdArgument]: chatId })));
  }

  private postOf(kind: string, key: string, title: string, text: string | null, severity: NotificationSeverity, open: CommandRun): NotificationPost {
    return new NotificationPost(this.nameOf(kind), key, title, text, severity, open, [], null);
  }

  private nameOf(name: string): QualifiedName {
    return QualifiedName.parse(Resources.formatQualifiedName(this.context.moduleId, name));
  }

  private show(post: NotificationPost): NotificationHandle | null {
    try {
      return this.context.postNotification(post);
    }
    catch (error) {
      this.context.log.write(Resources.formatNoticeNotPosted(post.kind.text, CoreResources.formatFailureKind(error)));
      return null;
    }
  }
}
