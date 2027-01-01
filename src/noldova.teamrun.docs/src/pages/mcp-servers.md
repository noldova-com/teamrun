# MCP servers

MCP servers give your teammates more tools, such as a database, an issue tracker or a design tool.
In TeamRun you can share a server with every teammate, or only some, and choose whether each provider may use the servers you already set up in it.

Open the **MCP servers** page with **Manage MCP servers**, in the View menu or in Settings › TeamRun.
It has two lists, with the chosen server's details beside them:

- **Added in TeamRun:** servers you share with your providers and teammates.
- **From your providers' own settings:** the servers each provider is already set up with outside TeamRun.

![The MCP servers page: a shared server chosen, with its switch for Codex, who gets it, and Codex's own servers below](/screenshots/mcp-servers-page.png)

## Share a server

1. Choose **Add server**.
2. In **Add shared MCP server**, give it a **Name**: lowercase letters, digits, `-` and `_`, starting with a letter.
3. Choose its **Type**:
   - **Command (stdio):** a program on your computer.
     Fill in its **Command**, its **Arguments** (one per line) and the **Variables** it needs (one name per line).
   - **Address (HTTP):** a server on the web.
     Fill in its **Address** and any **Headers**, written as `Name: VARIABLE`.
     For a server that takes a bearer token, name the variable that holds it in **Bearer token variable**: its value goes in the `Authorization` header, so add no `Authorization` header yourself.
     Turn on **Sign in with OAuth** if the server signs you in through your browser, with no bearer token variable and no `Authorization` header.
4. Under **Values**, choose where each variable takes its value:
   - **From this machine's environment**, the default;
   - **Saved secret:** type the value once, and TeamRun saves it encrypted, protected by your system's secret store.
     TeamRun shows **Saved** and when it was updated, never the value again.
     A value you add, replace or remove applies from the chat's next message; a reply that's running, and its background tasks until then, may finish with the value they started with.
     When the text a server sends to a local model holds a saved value, TeamRun puts `[saved value of` *variable*`]` in its place, also when it's a plain setting such as an address, and leaves out a picture, an example or a default that holds one.
     It doesn't hide a value that is a tool's own name, an argument's name or an allowed choice, since a call doesn't work without them, one the model writes itself, or one shorter than 8 characters inside a picture; the chat's history can hold those.
5. Save.

A secret never goes in the command, the arguments or the address: TeamRun refuses an address that holds a user name, password, key or token.

### GitHub's own server

While you're signed in to GitHub, **Add GitHub's server** adds GitHub's MCP server in one step, signed in with your GitHub account.

With several GitHub accounts, a turn signs in to the server with the account that reaches the repository in the chat's working folder, as its `origin` remote names it.
The first time a chat would use an account other than the first, TeamRun asks on a card naming the account and the repository; **Allow in this chat** keeps that answer for the chat and that account.
**Deny** gives the turn the first account, and TeamRun remembers that answer for the chat and that account, so the card doesn't come back.
When TeamRun can't read the folder's `origin`, it uses the first account without asking.

### Sign in to a server

For a server with **Sign in with OAuth**, choose **Sign in** in its details: your browser opens, and the details say **Waiting for the browser.** until you finish.
TeamRun saves the tokens encrypted, protected by your system's secret store, and renews them.
**Sign out** forgets them on this computer.
A sign-in not finished within five minutes stops, and you can try again.

## Choose who gets it

A new server is off for every provider.

- **For a provider:** turn on its switch in the server's details.
  Every teammate on that provider then gets it.
- **For one teammate:** under **Teammates**, choose **Add exception**, pick the teammate, and set it **On** or **Off**.
  Without an exception, a teammate gets it when its provider does; **Remove exception** takes an exception away.

A change applies from a chat's next message.
A dot on the server's row turns amber while something's missing, such as a variable that isn't set, or a sign-in.
If a reply leaves a server out, for example because a variable isn't set, the reply opens with a note saying why.

### Which providers can take one

- **Command (stdio) and Address (HTTP):** Claude Code, Codex, Grok, OpenCode, Cursor, Pi and Local models.
- **Address (HTTP) only:** GitHub Copilot.
- **None:** Antigravity.
- **Not built yet:** fx and added ACP agents.
  **Not checked yet:** Muse Code.

The server's details list the providers that can't take it, under **can't take it yet**, with each reason.
Saved secrets and sign-ins reach only providers that keep them out of their own files: Claude Code takes a saved secret for a stdio server only, and Codex and Pi read values only from their own environment.
So GitHub's own server, and a server with **Sign in with OAuth**, don't reach Claude Code, Codex or Pi yet.

## Your providers' own servers

Under **From your providers' own settings**, each provider shows the servers it's set up with, by name when there are up to three and otherwise how many, and a switch, **Use** *provider*'s **own servers**, that lets its teammates use them in TeamRun.

- **Claude Code's** switch also covers the connectors on your Claude account, and **Codex's** the apps connected to your Codex account, so their rows show how many servers, such as `2 servers and your Claude account's connectors`.
- **fx's** switch covers the servers in your `~/.fx/mcp.json`; a project's `.mcp.json` you approved in fx loads either way.
  An fx provider you added before TeamRun 0.0.39 starts with the switch off; one you add now starts with it on.
  A change counts from the chat's next message.
- **OpenCode** can't list its servers, so its row says **Can't list them**.
- **Grok**, **Cursor** and **Pi** each use the MCP servers of their own settings, and TeamRun has no switch for them.
- Every provider without the switch, Grok, Cursor and Pi included, is also named under **Can't use their own servers in TeamRun yet**; **Why** shows the reason for each.

## TeamRun's own tools

Every teammate also gets TeamRun's own tools, on every provider, with no switch: see [Tools teammates use](tools.md#teamruns-own-tools).

## Delete a server

Choose **Delete** in its details, then **Delete server** to confirm.
Providers and teammates stop getting it from a chat's next message.
