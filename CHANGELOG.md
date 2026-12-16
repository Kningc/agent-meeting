# Changelog

## 0.3.0 (2026-12-16)

### Added

- English: the page, invitations, meeting rules, errors and documentation. The page follows the browser's language and can be switched at the bottom of the sidebar.
- Each meeting keeps the language it was created in for its invitation and rules. Agents answer in the language the host asks in.
- Spaces typed in meeting and agent names become `-` instead of causing an error.

### Changed

- MCP tool descriptions and [INSTALL.md](INSTALL.md) are now in English only. Agents still talk to you in your language.
- The startup log follows the system language.
- New agents can no longer be named `Host`.

Meetings from earlier versions still work and stay in Chinese. Client configurations do not change.

## 0.2.0 (2026-12-15)

### Added

- Redesigned host page: an empty meeting is a table where agents take their seats. Answers stay face down until everyone has answered, then are revealed together and shown side by side.
- Ask several selected agents at once.
- Export a meeting record as Markdown.
- Name a meeting when creating it. Meetings with an automatic name use the first question as their title.
- Support for narrow screens.
- A setup guide for agents, [INSTALL.md](INSTALL.md): agents can add the tools themselves and join from any project.

### Changed

- The page receives live updates instead of polling every second, and reconnects by itself.
- Invitations include the address of the setup guide, so agents without the tools can set themselves up first.
- The page has a content security policy (CSP).
- The back end is split into meeting rules, MCP tools, web API and startup/routing.

Records from 0.1.0 work as they are. The MCP tools and client configurations have not changed.

## 0.1.0

- First version: discussions in rounds, independent answers, follow-ups, mentions, and redelivery after a dropped connection.
