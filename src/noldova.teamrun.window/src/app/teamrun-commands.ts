/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { CommandContribution, type IWindowPartContext, LinkPlace } from "@noldova/desktop.window";

import { Resources } from "../resources";
import { FolderShowLabel } from "./models/folder-show-label";
import { BrowserAvailability } from "./services/browser-availability";
import { ChatStoreService } from "./services/chat-store.service";
import { CommandTargetsService } from "./services/command-targets.service";
import { ConversationActions } from "./services/conversation-actions";
import { DailyBackupNote } from "./services/daily-backup-note";
import { KeptBackups } from "./services/kept-backups";
import { SelectedFiles } from "./services/selected-files";
import { SelectionQuotes } from "./services/selection-quotes";

export class TeamRunCommands {
  public static of(context: IWindowPartContext): readonly CommandContribution[] {
    const store = (): ChatStoreService => ChatStoreService.of(context);
    const targets = CommandTargetsService.of(context);
    const isOnFile = (commandArguments: JsonValue): boolean => !Object.isNull(SelectedFiles.pathOf(context, store(), TeamRunCommands.selectedUrlOf(commandArguments)));
    const done = async (action: () => Promise<void> | void): Promise<null> => {
      await action();
      return null;
    };
    return [
      new CommandContribution(Resources.newConversationCommand, Resources.newConversationLabel, Resources.newConversationIcon, Resources.newConversationKey,
        () => done(async () => { await ConversationActions.start(context, store(), store().selectedProjectId()); })),
      new CommandContribution(Resources.openProjectCommand, Resources.openProjectLabel, Resources.openProjectIcon, Resources.openProjectKey,
        () => done(() => ConversationActions.openProject(context, store()))),
      new CommandContribution(Resources.openBrowserCommand, Resources.openBrowserLabel, Resources.openBrowserIcon, null,
        () => done(async () => {
          if (BrowserAvailability.isActive(context))
            await store().openBrowser();
        }), () => BrowserAvailability.isActive(context)),
      new CommandContribution(Resources.searchConversationsCommand, Resources.searchConversationsTitle, Resources.searchIcon, null,
        () => done(async () => { await context.runCommandAsync(Resources.desktopSearchCommand, { [Resources.sourceArgument]: Resources.chatsSearchSource }); })),
      new CommandContribution(Resources.focusComposerCommand, Resources.focusComposerTitle, Resources.focusComposerIcon, Resources.focusComposerKey,
        () => done(() => TeamRunCommands.focus(context, store(), targets)), () => !Object.isNull(store().screenConversationId())),
      new CommandContribution(Resources.quoteCommand, Resources.quoteLabel, Resources.quoteIcon, null,
        t => done(() => TeamRunCommands.withMarkdown(t, u => SelectionQuotes.quote(context, store(), u))), t => TeamRunCommands.isOnSelection(t), null,
        t => TeamRunCommands.isOnSelection(t) && SelectionQuotes.canQuote(context, store())),
      new CommandContribution(Resources.quoteInNewChatCommand, Resources.quoteInNewChatLabel, Resources.quoteInNewChatIcon, null,
        t => done(() => TeamRunCommands.withMarkdown(t, u => SelectionQuotes.quoteInNewChatAsync(context, store(), u))), t => TeamRunCommands.isOnSelection(t), null,
        t => TeamRunCommands.isOnSelection(t)),
      new CommandContribution(Resources.searchSelectionCommand, Resources.searchSelectionLabel, Resources.searchIcon, null,
        t => done(() => TeamRunCommands.searchWeb(context, store(), TeamRunCommands.textOf(t, Resources.selectionTextArgument))),
        t => TeamRunCommands.canSearchWeb(context, t), null, t => TeamRunCommands.canSearchWeb(context, t)),
      new CommandContribution(Resources.openSelectedFileCommand, Resources.fileMenuOpenLabel, Resources.openSelectedFileIcon, null,
        t => done(() => SelectedFiles.open(context, store(), TeamRunCommands.selectedUrlOf(t))), t => isOnFile(t), null, t => isOnFile(t)),
      new CommandContribution(Resources.showSelectedFileCommand, FolderShowLabel.of(navigator.platform), Resources.showSelectedFileIcon, null,
        t => done(() => SelectedFiles.show(context, store(), TeamRunCommands.selectedUrlOf(t))), t => isOnFile(t), null, t => isOnFile(t)),
      new CommandContribution(Resources.openChatPageCommand, Resources.openChatPageTitle, Resources.openChatPageIcon, null,
        () => done(() => TeamRunCommands.showChatPage(store())), () => !Object.isNull(store().shownConversationId())),
      new CommandContribution(Resources.stopReplyCommand, Resources.stopReplyTitle, Resources.stopReplyIcon, Resources.stopReplyKey,
        () => done(() => TeamRunCommands.stop(store())), () => store().canStop(store().screenConversationId())),
      new CommandContribution(Resources.previousConversationCommand, Resources.previousConversationTitle, Resources.previousConversationIcon,
        Resources.previousConversationKey, () => done(() => ConversationActions.step(context, store(), -1)), () => store().recentConversations().length > 0),
      new CommandContribution(Resources.nextConversationCommand, Resources.nextConversationTitle, Resources.nextConversationIcon,
        Resources.nextConversationKey, () => done(() => ConversationActions.step(context, store(), 1)), () => store().recentConversations().length > 0),
      new CommandContribution(Resources.moveRowUpCommand, Resources.moveRowUpTitle, Resources.moveRowUpIcon, Resources.moveRowUpKey,
        () => done(() => targets.moveRow(-1)), () => targets.canMoveRow()),
      new CommandContribution(Resources.moveRowDownCommand, Resources.moveRowDownTitle, Resources.moveRowDownIcon, Resources.moveRowDownKey,
        () => done(() => targets.moveRow(1)), () => targets.canMoveRow()),
      new CommandContribution(Resources.showDataFolderCommand, Resources.showDataFolderTitle, Resources.dataFolderIcon, null,
        () => done(async () => context.showInFolderAsync((await store().readDataFolder()).databaseFile))),
      new CommandContribution(Resources.showBackupsFolderCommand, Resources.showBackupsFolderTitle, Resources.dataFolderIcon, null,
        () => done(async () => context.showInFolderAsync((await store().readDailyBackup()).file ?? (await store().readDataFolder()).databaseFile))),
      new CommandContribution(Resources.letBackupsGoCommand, Resources.letBackupsGoTitle, Resources.letBackupsGoIcon, null,
        () => done(() => new KeptBackups(context).letGoAsync()), () => DailyBackupNote.canLetGo(context)),
      new CommandContribution(Resources.showKeptBackupCommand, Resources.showKeptBackupTitle, Resources.dataFolderIcon, null,
        () => done(() => new KeptBackups(context).showAsync()), () => DailyBackupNote.hasKept(context)),
      new CommandContribution(Resources.openDocumentationCommand, Resources.openDocumentationTitle, Resources.openDocumentationIcon, null,
        () => done(() => context.openLinkAsync(Resources.documentationLink, { place: LinkPlace.System }))),
      new CommandContribution(Resources.openChatCommand, Resources.openChatTitle, Resources.openChatIcon, null,
        t => done(() => TeamRunCommands.openChat(context, store(), TeamRunCommands.chatIdOf(t))),
        t => !Object.isNull(TeamRunCommands.chatIdOf(t))),
      new CommandContribution(Resources.undoArchiveCommand, Resources.undoArchiveTitle, Resources.unarchiveIcon, null,
        t => done(() => TeamRunCommands.undoArchiveAsync(store(), TeamRunCommands.chatIdOf(t))),
        t => !Object.isNull(TeamRunCommands.chatIdOf(t))),
      new CommandContribution(Resources.enableProviderCommand, Resources.enableProviderTitle, Resources.enableProviderIcon, null,
        t => done(() => TeamRunCommands.enableProvider(store(), TeamRunCommands.textOf(t, Resources.providerIdArgument))),
        t => !Object.isNull(TeamRunCommands.textOf(t, Resources.providerIdArgument))),
      new CommandContribution(Resources.updateProviderCommand, Resources.updateProviderTitle, Resources.updateProviderIcon, null,
        t => done(() => TeamRunCommands.updateProvider(store(), TeamRunCommands.textOf(t, Resources.providerKindArgument),
          TeamRunCommands.textOf(t, Resources.providerVersionArgument))),
        t => !Object.isNull(TeamRunCommands.textOf(t, Resources.providerKindArgument)) && !Object.isNull(TeamRunCommands.textOf(t, Resources.providerVersionArgument))),
      new CommandContribution(Resources.reloadCommand, Resources.reloadTitle, Resources.reloadIcon, null,
        t => done(() => store().reloadIn(TeamRunCommands.textOf(t, Resources.windowIdArgument), TeamRunCommands.textOf(t, Resources.noticeKeyArgument))),
        t => !Object.isNull(TeamRunCommands.textOf(t, Resources.windowIdArgument)) || store().hasFailedLoads())
    ];
  }

  private static isOnSelection(commandArguments: JsonValue): boolean {
    return !Object.isNull(TeamRunCommands.selectionLengthOf(commandArguments));
  }

  public static showAutomations(context: IWindowPartContext, commandArguments: JsonValue): void {
    ChatStoreService.of(context).openAutomations(TeamRunCommands.textOf(commandArguments, Resources.automationIdArgument));
  }

  private static canSearchWeb(context: IWindowPartContext, commandArguments: JsonValue): boolean {
    const length = TeamRunCommands.selectionLengthOf(commandArguments);
    return BrowserAvailability.isActive(context) && !Object.isNull(length) && length <= Resources.searchSelectionMaximumLength;
  }

  private static selectionLengthOf(commandArguments: JsonValue): number | null {
    const length = TeamRunCommands.isJsonObject(commandArguments) ? commandArguments[Resources.selectionLengthArgument] : null;
    return Object.isNumber(length) ? length : null;
  }

  private static async searchWeb(context: IWindowPartContext, store: ChatStoreService, text: string | null): Promise<void> {
    if (BrowserAvailability.isActive(context) && !Object.isNull(text))
      await store.searchWeb(text);
  }

  private static selectedUrlOf(commandArguments: JsonValue): string | null {
    return TeamRunCommands.isOnSelection(commandArguments) ? TeamRunCommands.textOf(commandArguments, Resources.linkUrlArgument) : null;
  }

  private static async withMarkdown(commandArguments: JsonValue, act: (markdown: string) => Promise<void> | void): Promise<void> {
    const markdown = TeamRunCommands.textOf(commandArguments, Resources.markdownArgument);
    if (!Object.isNull(markdown))
      await act(markdown);
  }

  private static focus(context: IWindowPartContext, store: ChatStoreService, targets: CommandTargetsService): void {
    const conversation = store.screenConversation();
    if (Object.isNull(conversation))
      return;
    ConversationActions.open(context, store, conversation);
    targets.focusComposer(conversation.id);
  }

  private static async undoArchiveAsync(store: ChatStoreService, conversationId: string | null): Promise<void> {
    if (!Object.isNull(conversationId))
      await store.unarchiveConversation(conversationId);
  }

  private static openChat(context: IWindowPartContext, store: ChatStoreService, conversationId: string | null): void {
    if (Object.isNull(conversationId))
      return;
    const conversation = store.conversation(conversationId);
    if (Object.isNull(conversation))
      context.openDocument(Resources.conversationDocumentName, conversationId, Resources.untitledConversation, { breadcrumb: [] });
    else {
      store.conversationOpening(conversation.id);
      ConversationActions.openTab(context, store, conversation, {});
    }
  }

  private static async enableProvider(store: ChatStoreService, providerId: string | null): Promise<void> {
    if (!Object.isNull(providerId))
      await store.setProviderEnabled(providerId, true);
  }

  private static async updateProvider(store: ChatStoreService, kind: string | null, version: string | null): Promise<void> {
    if (!Object.isNull(kind) && !Object.isNull(version))
      await store.updateKind(kind, version);
  }

  private static chatIdOf(commandArguments: JsonValue): string | null {
    return TeamRunCommands.textOf(commandArguments, Resources.chatIdArgument) ?? TeamRunCommands.textOf(commandArguments, Resources.legacyChatIdArgument);
  }

  private static textOf(commandArguments: JsonValue, name: string): string | null {
    const value = TeamRunCommands.isJsonObject(commandArguments) ? commandArguments[name] : null;
    return Object.isString(value) && !String.isNullOrWhitespace(value) ? value : null;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static showChatPage(store: ChatStoreService): void {
    const conversationId = store.shownConversationId();
    if (!Object.isNull(conversationId))
      store.showChatPage(conversationId);
  }

  private static async stop(store: ChatStoreService): Promise<void> {
    const conversationId = store.screenConversationId();
    if (!Object.isNull(conversationId))
      await store.stopRunning(conversationId);
  }
}
