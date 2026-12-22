# Privacy policy of Snippext

*Last updated: 22 December 2026*

Snippext is a text expander for Chrome. It has no server, makes no network requests, and contains no analytics, advertising or tracking. Nothing you type or store reaches its author, or anyone else, through the extension.

## What it handles, and why

| Data | What happens to it |
|---|---|
| **The text just before the caret**, in the field you are typing in | It is compared with your keywords, on your computer, and forgotten at once. It is never stored or sent. Password fields are never read. |
| **Your combos and groups** (keywords, texts, names) | They are stored with the storage of Chrome, so that they are there the next time. |
| **The sites you exclude, and whether Snippext is on** | They are stored in the same way, so that Snippext stays off where you want it off. |
| **The text on the clipboard** | It is read only when a combo that contains `#{clipboard}` expands, and put in the field you are typing in. It is not stored. |
| **The address of the current tab** | It is read when you click the icon, to show the name of the site and its switch. It is stored only if you exclude that site. |
| **The answers to `#{input:}`** | They are put in the text being expanded, and forgotten. |

## Where it is stored

Combos, groups and excluded sites are in the synced storage of Chrome (`chrome.storage.sync`). If sync is on in your browser, Chrome copies them to your Google account and to your other computers: this is done by Chrome, under the [privacy policy of Google](https://policies.google.com/privacy). Whether Snippext is on or off is kept only on each computer.

This storage is not encrypted by Snippext. Do not keep passwords or other secrets in your combos.

## Sharing

Snippext does not sell, share or transfer your data to anyone. No person can read it, its author included.

## Limited use

The use of the data described above complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. The data is used only to expand your combos, which is the single purpose of the extension. It is not used for advertising, to assess creditworthiness, or for any other purpose.

## Your control

In the page of Snippext you can change, export and delete every combo, group and excluded site at any time.

## Changes and contact

Changes to this policy are published in this file, whose history is public. For questions, open an issue at <https://github.com/echidistanti/snippext/issues>.
