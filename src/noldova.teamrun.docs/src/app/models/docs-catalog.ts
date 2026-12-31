/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SiteDocsGroup } from "@noldova/ui.components.angular/site/docs";

import { Resources } from "../../resources";
import { DocsGroup } from "../enums/docs-group";
import { DocsPage } from "./docs-page";
import { DocsPageText } from "./docs-page-text";

export class DocsCatalog {
  public static readonly home: DocsPage = DocsCatalog.page(Resources.homeTitle, Resources.homePath, DocsGroup.Start, Resources.homeFile);
  public static readonly changelog: DocsPage = DocsCatalog.page(Resources.changelogTitle, "changelog", DocsGroup.Reference);
  public static readonly pages: readonly DocsPage[] = [
    DocsCatalog.home,
    DocsCatalog.page(Resources.gettingStartedTitle, "getting-started", DocsGroup.Start),
    DocsCatalog.page(Resources.installTitle, "install", DocsGroup.Start),
    DocsCatalog.page(Resources.windowTitle, "window", DocsGroup.Start),
    DocsCatalog.page(Resources.todayTitle, "today", DocsGroup.Chats),
    DocsCatalog.page(Resources.chatsTitle, "chats", DocsGroup.Chats),
    DocsCatalog.page(Resources.messagesTitle, "messages", DocsGroup.Chats),
    DocsCatalog.page(Resources.teammatesTitle, "teammates", DocsGroup.Chats),
    DocsCatalog.page(Resources.permissionsTitle, "permissions", DocsGroup.Chats),
    DocsCatalog.page(Resources.approvingTitle, "approving", DocsGroup.Chats),
    DocsCatalog.page(Resources.automationsTitle, "automations", DocsGroup.Chats),
    DocsCatalog.page(Resources.projectsTitle, "projects", DocsGroup.Chats),
    DocsCatalog.page(Resources.organizationTitle, "organization", DocsGroup.Organization),
    DocsCatalog.page(Resources.organizationBuildTitle, "organization-build", DocsGroup.Organization),
    DocsCatalog.page(Resources.organizationMessagesTitle, "organization-messages", DocsGroup.Organization),
    DocsCatalog.page(Resources.toolsTitle, "tools", DocsGroup.Tools),
    DocsCatalog.page(Resources.terminalsTitle, "terminals", DocsGroup.Tools),
    DocsCatalog.page(Resources.browserTitle, "browser", DocsGroup.Tools),
    DocsCatalog.page(Resources.gitTitle, "git", DocsGroup.Tools),
    DocsCatalog.page(Resources.mcpServersTitle, "mcp-servers", DocsGroup.Tools),
    DocsCatalog.page(Resources.computerUseTitle, "computer-use", DocsGroup.Tools),
    DocsCatalog.page(Resources.outsideSessionsTitle, "outside-sessions", DocsGroup.Tools),
    DocsCatalog.page(Resources.sustainTitle, "sustain", DocsGroup.Tools),
    DocsCatalog.page(Resources.providersTitle, "providers", DocsGroup.Providers),
    DocsCatalog.page(Resources.providerFeaturesTitle, "provider-features", DocsGroup.Providers),
    DocsCatalog.page(Resources.acpAgentsTitle, "acp-agents", DocsGroup.Providers),
    DocsCatalog.page(Resources.settingsTitle, "settings", DocsGroup.Reference),
    DocsCatalog.page(Resources.shortcutsTitle, "shortcuts", DocsGroup.Reference),
    DocsCatalog.page(Resources.commandLineTitle, "command-line", DocsGroup.Reference),
    DocsCatalog.page(Resources.privacyTitle, "privacy", DocsGroup.Reference),
    DocsCatalog.page(Resources.troubleshootingTitle, "troubleshooting", DocsGroup.Reference),
    DocsCatalog.page(Resources.faqTitle, "faq", DocsGroup.Reference),
    DocsCatalog.changelog,
    DocsCatalog.page(Resources.websitePrivacyTitle, "website-privacy", DocsGroup.Reference)
  ];
  public static readonly menuGroups: readonly SiteDocsGroup[] = Object.values(DocsGroup)
    .map(t => new SiteDocsGroup(Resources.groupLabels[t], DocsCatalog.pages.filter(u => u.group === t)))
    .filter(t => t.pages.length > 0);

  private static page(title: string, path: string, group: DocsGroup, file: string = path): DocsPage {
    return new DocsPage(title, path, group, file, DocsPageText.of(file));
  }
}
