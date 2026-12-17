# Browser and pages

Teammates can browse the web in a page of the chat's own, which you can watch, and they can show you their work as a page: a report, a comparison, a mock-up.

## The chat's Browser page

Each chat has its own Browser page, which its teammates drive.
Open it with the Browser button in the top bar, or **Open the chat's Browser page** in the command search.

**Open browser**, in the Explorer, opens a Browser tab of your own, for your own browsing.

![A chat with its Browser page open in a tab of its own, Trail conditions, and the reply's Browser steps open](/screenshots/browser-chat-page.png)

### Follow a link yourself

When you follow a link inside the Browser page, the site opens and joins the workspace's allowed sites if it isn't there already.
Inside that page, middle-click or Ctrl+click (Cmd+click on macOS) opens a link in a background tab so you can keep your place.
A teammate's clicks stay within the sites the workspace allows.

### What teammates may do

- **Read a page, take a screenshot, and open a page on a site the workspace allows:** no card.
- **Open a site the workspace doesn't allow yet:** a card asks you; you can allow it once, or allow the site for the workspace.
- **Click and type:** a card asks you, unless you allowed it earlier for the chat.
  In an unrestricted mode, only a high-risk one asks, such as typing into a password field or sending a form that has one.
  A card can offer **I'll type it myself**: you type into the field yourself, for example a password, and the teammate never sees it.

Each step shows in the reply in plain words, such as `Opened docs.example.com/pricing` or `Clicked "Choose Team"`, with how it was decided: `you allowed it`, `allowed earlier`, `low risk, allowed`, `allowed by this chat's mode` or `you typed it yourself`.
Open a step to see the page and a screenshot.

## Pages your teammates show you

A teammate can turn an HTML file it wrote in the chat's folder into a page, and show it to you: it opens as a tab.
Ask, for example:

> @Reviewer show the comparison as a page.

The reply shows the page as one line: its icon, its title as a link, then its version, who made or edited it and how long ago.
Click the title, or press Enter or Space on it, to open the page, or to bring its tab forward when it's already open.
The line leaves out a maker or editor the reply's name already gives.
When the line is narrow, it hides the maker or editor first, then the age, and keeps the version; a long title ends in "…".
Hover over the title for the full title and details.

![A page's toolbar: Reload, its title with version and maker, Open in the system browser, Save as file, Print or save as PDF, and More](/screenshots/browser-page-tab.png)

The page's toolbar has:

- **Reload**;
- its title, with its version, who made it and who edited it last;
- **Open in the system browser**, **Save as file** and **Print or save as PDF**;
- **More**: **Copy the file's path**, **Show the file in its folder**, **Versions**, **Zoom in**, **Zoom out**, **Actual size** and **Close the page**.

A page keeps its last 50 versions.
Open an older one from **Versions**: it shows read-only, with **Restore this version** and **Back to the current version**.

### The Pages panel

The **Pages** panel, in the right dock, lists the chat's pages, the most recently changed first.
Each row's menu has **Open**, **Open in the system browser**, **Save as file…** and **Copy the file's path**.

### Good to know

- A page runs on your computer, closed off from the rest of TeamRun.
  It can load scripts only from cdnjs, jsDelivr and unpkg, and styles and fonts only from those and Google Fonts.
- A page's address works only while TeamRun runs.
- Pictures a page names by a path from its file, such as `shots/before.png`, are kept in the page when it's shown, so it prints and saves whole.
  Each must be in the chat's folders; if one is missing or outside them, TeamRun tells the teammate which and doesn't show the page.
- If a page stops responding, TeamRun covers it until it answers again, and **Reload** starts it again at once; the rest of TeamRun is fine.
