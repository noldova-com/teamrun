/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import {
  CommandContribution,
  ContentPadding,
  DockSide,
  DocumentContribution,
  type IWindowPart,
  type IWindowPartContext,
  PlaceholderContribution,
  SettingsPageContribution,
  ViewContribution
} from "@noldova/desktop.window";
import { EmbeddedTerminal, TerminalStartFolder } from "@noldova/terminal.window";

import { Resources } from "../resources";
import { PagesViewComponent } from "./components/pages/pages-view/pages-view.component";
import { ViewPlace } from "./models/view-place";
import { WorkDotDocument } from "./models/work-dot-document";
import { AbilitySettingsRows } from "./services/ability-settings-rows";
import { BackgroundTaskStoreService } from "./services/background-task-store.service";
import { OrganizationCatalog } from "./services/organization-catalog";
import { OrganizationFlowService } from "./services/organization-flow.service";
import { OrganizationLayoutState } from "./services/organization-layout-state";
import { OrganizationLayoutService } from "./services/organization-layout.service";
import { OrganizationStoreService } from "./services/organization-store.service";
import { OrganizationTabs } from "./services/organization-tabs";
import { BrowserAvailability } from "./services/browser-availability";
import { ChatDetails } from "./services/chat-details";
import { ChatGitRoots } from "./services/chat-git-roots";
import { ChatPageAction } from "./services/chat-page-action";
import { ChatPullRequests } from "./services/chat-pull-requests";
import { ChatStoreService } from "./services/chat-store.service";
import { ChatTerminals } from "./services/chat-terminals";
import { ClippedContentService } from "./services/clipped-content.service";
import { ClockService } from "./services/clock.service";
import { ComputerUseBorder } from "./services/computer-use-border";
import { ConversationActions } from "./services/conversation-actions";
import { ConversationLoader } from "./services/conversation-loader";
import { DailyBackupNote } from "./services/daily-backup-note";
import { EngineResync } from "./services/engine-resync";
import { ImageViewerService } from "./services/image-viewer.service";
import { InlineTerminals } from "./services/inline-terminals";
import { NeedsYouService } from "./services/needs-you.service";
import { NotPutBackStoreService } from "./services/not-put-back-store.service";
import { PageEditors } from "./services/page-editors";
import { PageDocuments } from "./services/pages/page-documents";
import { PanelRequests } from "./services/panel-requests";
import { PersonFlagStoreService } from "./services/person-flag-store.service";
import { PlanUsageStatus } from "./services/plan-usage-status";
import { ProjectsLayoutService } from "./services/projects-layout.service";
import { PushedPullRequests } from "./services/pushed-pull-requests";
import { SubAgentsBadge } from "./services/sub-agents-badge";
import { TitleModelOptions } from "./services/title-model-options";
import { ReminderStoreService } from "./services/reminder-store.service";
import { TimeFormatService } from "./services/time-format.service";
import { WorkCheckStoreService } from "./services/work-check-store.service";
import { TeamRunSearchSources } from "./services/teamrun-search-sources";
import { TeammateStatusStoreService } from "./services/teammate-status-store.service";
import { TeamRunCommands } from "./teamrun-commands";

export class TeamRunWindowPart implements IWindowPart {
  public readonly moduleId: string = "teamrun";

  private activeContext: IWindowPartContext | null = null;
  private releaseStartFolder: (() => void) | null = null;
  private releaseTitleModels: (() => void) | null = null;
  private releaseGitFolder: (() => void) | null = null;
  private releasePages: (() => void) | null = null;
  private chatTerminals: ChatTerminals | null = null;

  public get context(): IWindowPartContext | null {
    return this.activeContext;
  }

  public activateAsync(context: IWindowPartContext): Promise<void> {
    this.activeContext = context;
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    const store = ChatStoreService.watch(context);
    PersonFlagStoreService.of(context);
    NotPutBackStoreService.of(context);
    OrganizationCatalog.of(context);
    PanelRequests.register(context, store);
    SubAgentsBadge.register(context, store);
    OrganizationTabs.register(context, store);
    AbilitySettingsRows.register(context, store);
    ComputerUseBorder.register(context);
    BrowserAvailability.register(context);
    TimeFormatService.register(context);
    DailyBackupNote.register(context);
    ChatDetails.register(context);
    void PushedPullRequests.of(context).startAsync();
    this.releaseStartFolder = TerminalStartFolder.provide(context, () => TeamRunWindowPart.startFolderOf(ChatStoreService.of(context)));
    this.releaseGitFolder = ChatGitRoots.provide(context, store);
    this.releasePages = PagesViewComponent.provide(context, store.shownConversationId, t => store.onShownConversationChanged(t),
      PageEditors.of(store), PageEditors.answererOf(store));
    const terminals = ChatTerminals.provide(context, store, null,
      (starter, kept) => new InlineTerminals(starter, EmbeddedTerminal.open, kept));
    this.chatTerminals = terminals;
    context.registerView(new ViewContribution(Resources.projectsViewName, Resources.explorerTitle, Resources.projectsViewIcon, DockSide.Left, true,
      () => import("./components/projects-view/projects-view.component").then(t => t.ProjectsViewComponent), ContentPadding.None, new ViewPlace(0, 10)));
    context.registerView(new ViewContribution(Resources.backgroundTasksViewName, Resources.backgroundTasksTitle, Resources.backgroundTasksViewIcon, DockSide.Right, true,
      () => import("./components/background-tasks-view/background-tasks-view.component").then(t => t.BackgroundTasksViewComponent), ContentPadding.None, new ViewPlace(0, 10)));
    context.registerView(new ViewContribution(Resources.pagesViewName, Resources.pagesTitle, Resources.pagesViewIcon, DockSide.Right, true,
      () => Promise.resolve(PagesViewComponent), ContentPadding.None, new ViewPlace(0, 15)));
    context.registerView(new ViewContribution(Resources.chatChangesViewName, Resources.chatChangesTitle, Resources.chatChangesViewIcon, DockSide.Right, true,
      () => import("./components/work-view/work-view.component").then(t => t.WorkViewComponent), ContentPadding.None,
      new ViewPlace(0, 20)));
    context.registerView(new ViewContribution(Resources.planViewName, Resources.plansTitle, Resources.planViewIcon, DockSide.Right, true,
      () => import("./components/plan-view/plan-view.component").then(t => t.PlanViewComponent), ContentPadding.None, new ViewPlace(1, 10)));
    context.registerView(new ViewContribution(Resources.subAgentsViewName, Resources.subAgentsTitle, Resources.subAgentsViewIcon, DockSide.Right, true,
      () => import("./components/sub-agents-view/sub-agents-view.component").then(t => t.SubAgentsViewComponent), ContentPadding.None, new ViewPlace(1, 20)));
    context.registerView(new ViewContribution(Resources.activityViewName, Resources.activityTitle, Resources.activityViewIcon, DockSide.Bottom, true,
      () => import("./components/activity-view/activity-view.component").then(t => t.ActivityViewComponent), ContentPadding.None, new ViewPlace(0, 10)));
    context.registerView(new ViewContribution(Resources.changesViewName, Resources.changesTitle, Resources.changesViewIcon, DockSide.Bottom, true,
      () => import("./components/changes-view/changes-view.component").then(t => t.ChangesViewComponent), ContentPadding.None, new ViewPlace(0, 20)));
    context.registerCommand(TeamRunWindowPart.opening(context, Resources.showTeammatesCommand, Resources.showTeammatesTitle, Resources.teammatesViewIcon,
      Resources.teammatesDocumentName, Resources.teammatesDocumentInstance, Resources.teammatesTitle));
    context.registerCommand(new CommandContribution(Resources.showAutomationsCommand, Resources.showAutomationsTitle, Resources.automationsViewIcon, null,
      commandArguments => {
        TeamRunCommands.showAutomations(context, commandArguments);
        return Promise.resolve(null);
      }));
    context.registerCommand(new CommandContribution(Resources.showProvidersCommand, Resources.showProvidersTitle, Resources.providersViewIcon, null, () => {
      ChatStoreService.of(context).openProviders();
      return Promise.resolve(null);
    }));
    context.registerCommand(new CommandContribution(Resources.showArchivedChatsCommand, Resources.showArchivedChatsTitle, Resources.archivedChatsIcon,
      null, () => {
        ConversationActions.openArchive(context);
        return Promise.resolve(null);
      }));
    context.registerCommand(TeamRunWindowPart.opening(context, Resources.showMcpServersCommand, Resources.showMcpServersTitle, Resources.mcpServersViewIcon,
      Resources.mcpServersDocumentName, Resources.mcpServersDocumentInstance, Resources.mcpServersTitle));
    context.registerCommand(TeamRunWindowPart.opening(context, Resources.showComputerUseGrantsCommand, Resources.showComputerUseGrantsTitle,
      Resources.computerUseGrantsViewIcon, Resources.computerUseGrantsDocumentName, Resources.computerUseGrantsDocumentInstance, Resources.computerUseGrantsTitle));
    context.registerCommand(TeamRunWindowPart.opening(context, Resources.showOutsideSessionsCommand, Resources.showOutsideSessionsTitle,
      Resources.outsideViewIcon, Resources.outsideDocumentName, Resources.outsideDocumentInstance, Resources.outsideTitle));
    context.registerCommand(new CommandContribution(Resources.showTodayCommand, Resources.showTodayTitle, Resources.todayIcon, Resources.showTodayKey, () => {
      ConversationActions.openToday(context);
      return Promise.resolve(null);
    }));
    context.registerCommand(TeamRunWindowPart.organizationChat(context, store, Resources.showOrganizationChatCommand, Resources.showOrganizationChatTitle,
      true));
    context.registerCommand(TeamRunWindowPart.organizationChat(context, store, Resources.hideOrganizationChatCommand, Resources.hideOrganizationChatTitle,
      false));
    for (const command of TeamRunCommands.of(context))
      context.registerCommand(command);
    context.registerCommand(terminals.command());
    PlanUsageStatus.register(context);
    this.releaseTitleModels = TitleModelOptions.provide(context, store);
    ChatPageAction.register(context, store);
    for (const source of TeamRunSearchSources.of(context))
      context.registerSearchSource(source);
    const conversations = new ConversationLoader(store, new ClockService());
    context.registerDocument(new DocumentContribution(Resources.conversationDocumentName, () => conversations.loadAsync(),
      ContentPadding.None, new WorkDotDocument(instance => conversations.whenReady(instance))));
    context.registerDocument(new DocumentContribution(Resources.imageDocumentName, () => import("./components/image-document/image-document.component").then(t => t.ImageDocumentComponent), ContentPadding.None));
    context.registerDocument(new DocumentContribution(Resources.organizationDocumentName,
      () => import("./components/organization-view/organization-view.component").then(t => t.OrganizationViewComponent), ContentPadding.None));
    context.registerDocument(new DocumentContribution(Resources.teammatesDocumentName, () => import("./components/teammates-view/teammates-view.component").then(t => t.TeammatesViewComponent), ContentPadding.None));
    context.registerDocument(new DocumentContribution(Resources.automationsDocumentName,
      () => import("./components/automations-view/automations-view.component").then(t => t.AutomationsViewComponent), ContentPadding.None));
    context.registerDocument(new DocumentContribution(Resources.providersDocumentName, () => import("./components/providers-view/providers-view.component").then(t => t.ProvidersViewComponent), ContentPadding.None));
    context.registerDocument(new DocumentContribution(Resources.mcpServersDocumentName, () => import("./components/mcp-servers-view/mcp-servers-view.component").then(t => t.McpServersViewComponent), ContentPadding.None));
    context.registerDocument(new DocumentContribution(Resources.computerUseGrantsDocumentName,
      () => import("./components/computer-use-grants-view/computer-use-grants-view.component").then(t => t.ComputerUseGrantsViewComponent), ContentPadding.None));
    context.registerDocument(new DocumentContribution(Resources.outsideDocumentName,
      () => import("./components/outside-connection-view/outside-connection-view.component").then(t => t.OutsideConnectionViewComponent), ContentPadding.None));
    context.registerDocument(new DocumentContribution(Resources.archivedChatsDocumentName,
      () => import("./components/archived-chats-view/archived-chats-view.component").then(t => t.ArchivedChatsViewComponent), ContentPadding.None));
    context.registerDocument(new DocumentContribution(Resources.todayDocumentName,
      () => import("./components/today-view/today-view.component").then(t => t.TodayViewComponent), ContentPadding.None));
    PageDocuments.register(context);
    context.registerPlaceholder(new PlaceholderContribution(Resources.noChatPlaceholderName,
      () => import("./components/conversation-placeholder/conversation-placeholder.component").then(t => t.ConversationPlaceholderComponent), ContentPadding.None));
    context.registerSettingsPage(new SettingsPageContribution(Resources.abilitiesPageName,
      () => import("./components/abilities-page/abilities-page.component").then(t => t.AbilitiesPageComponent)));
    context.registerSettingsPage(new SettingsPageContribution(Resources.apiKeysPageName,
      () => import("./components/api-keys-page/api-keys-page.component").then(t => t.ApiKeysPageComponent)));
    context.registerSettingsPage(new SettingsPageContribution(Resources.instructionsPageName,
      () => import("./components/instructions-page/instructions-page.component").then(t => t.InstructionsPageComponent)));
    context.registerSettingsPage(new SettingsPageContribution(Resources.scratchFoldersPageName,
      () => import("./components/scratch-folders-page/scratch-folders-page.component").then(t => t.ScratchFoldersPageComponent)));
    context.registerSettingsPage(new SettingsPageContribution(Resources.privateFoldersPageName,
      () => import("./components/private-folders-page/private-folders-page.component").then(t => t.PrivateFoldersPageComponent)));
    return Promise.resolve();
  }

  public reconnectAsync(): Promise<boolean> {
    const context = this.activeContext;
    if (Object.isNull(context))
      return Promise.resolve(false);
    PanelRequests.reportAgain(context);
    SubAgentsBadge.reload(context);
    ComputerUseBorder.reload(context);
    DailyBackupNote.reload(context);
    EngineResync.request(context);
    PagesViewComponent.resync(context);
    ClippedContentService.resync(context);
    return ChatStoreService.resync(context).then(t => {
      if (t)
        TitleModelOptions.reload(context);
      return t;
    });
  }

  public async deactivateAsync(): Promise<void> {
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
    this.releaseStartFolder?.();
    this.releaseStartFolder = null;
    this.releaseTitleModels?.();
    this.releaseTitleModels = null;
    this.releaseGitFolder?.();
    this.releaseGitFolder = null;
    this.releasePages?.();
    this.releasePages = null;
    const terminals = this.chatTerminals;
    this.chatTerminals = null;
    if (!Object.isNull(this.activeContext)) {
      PanelRequests.release(this.activeContext);
      SubAgentsBadge.release(this.activeContext);
      OrganizationTabs.release(this.activeContext);
      ChatPullRequests.release(this.activeContext);
      PushedPullRequests.release(this.activeContext);
      AbilitySettingsRows.release(this.activeContext);
      ComputerUseBorder.release(this.activeContext);
      DailyBackupNote.release(this.activeContext);
      BrowserAvailability.release(this.activeContext);
      TimeFormatService.release(this.activeContext);
      ChatDetails.release(this.activeContext);
      ImageViewerService.release(this.activeContext);
      PlanUsageStatus.release(this.activeContext);
      NeedsYouService.release(this.activeContext);
      PersonFlagStoreService.release(this.activeContext);
      NotPutBackStoreService.release(this.activeContext);
      ChatPageAction.release(this.activeContext);
      PageDocuments.release(this.activeContext);
      BackgroundTaskStoreService.release(this.activeContext);
      ReminderStoreService.release(this.activeContext);
      WorkCheckStoreService.release(this.activeContext);
      OrganizationStoreService.release(this.activeContext);
      OrganizationLayoutService.release(this.activeContext);
      OrganizationFlowService.release(this.activeContext);
      TeammateStatusStoreService.release(this.activeContext);
      ProjectsLayoutService.release(this.activeContext);
      ChatStoreService.release(this.activeContext);
    }
    this.activeContext = null;
    await terminals?.removeAsync();
  }

  private static startFolderOf(store: ChatStoreService): string | null {
    const shown = store.shownConversationId();
    return Object.isNull(shown) ? null : store.folderOf(shown);
  }

  private static opening(context: IWindowPartContext, name: string, title: string, icon: string, document: string, instance: string,
    documentTitle: string): CommandContribution {
    return new CommandContribution(name, title, icon, null, () => {
      context.openDocument(document, instance, documentTitle);
      return Promise.resolve(null);
    });
  }

  private static organizationChat(context: IWindowPartContext, store: ChatStoreService, name: string, title: string, shown: boolean): CommandContribution {
    const state = (): OrganizationLayoutState | null => {
      const organizationId = store.organizationInView();
      return Object.isNull(organizationId) ? null : OrganizationLayoutState.of(context, organizationId);
    };
    return new CommandContribution(name, title, Resources.organizationChatIcon, null, () => {
      state()?.showChat(shown);
      return Promise.resolve(null);
    }, () => !Object.isNull(state()), null, () => {
      const found = state();
      return !Object.isNull(found) && found.layout().isChatShown !== shown;
    });
  }
}
