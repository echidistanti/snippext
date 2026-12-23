<img src="icons/icon.svg" alt="" width="72" align="right">

# Snippext

**A small text expander for Chrome.** Type a short keyword in a web page and it turns into the text you stored for it: a signature, an address, today's date, a reply you write ten times a day.

```text
you type        →  you get
@@              →  jane.doe@example.com
;sig            →  Kind regards,
                   Jane Doe
;today          →  2026-12-22                (#{dateTime:yyyy-MM-dd})
;meet           →  asks for a name, then writes the whole invitation
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/options-dark.png">
  <img src="screenshots/options-light.png" alt="The page with the combos: a list of keywords with their texts, in two groups, each with its own switch.">
</picture>

Snippext is the browser companion of [Mantice](https://github.com/echidistanti/mantice), a text expander for Windows. It reads and writes the same combo list, and runs in Chrome on Windows, macOS and Linux. No account of its own, no server, no dependencies: plain JavaScript, with no build step.

## Contents

- [Features](#features)
- [Installation](#installation)
- [Getting started](#getting-started)
- [Variables](#variables)
- [Import and export](#import-and-export)
- [Where it works, and where it does not](#where-it-works-and-where-it-does-not)
- [Privacy and permissions](#privacy-and-permissions)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [License and credits](#license-and-credits)

## Features

- **Combos**: a keyword and the text it stands for. The text appears as soon as the keyword is complete or, if you prefer, when you type a space after it.
- **Whole words or anywhere**, and **case sensitive or not**, for each combo. When several keywords match, the longest wins.
- **[Variables](#variables)** for dates, the clipboard, a value to ask for, other combos, and the position of the caret.
- **Groups**, with a switch for each group and each combo.
- **Synced by Chrome** between your computers, with the Google account of your browser.
- **Import and export** in the format of Mantice and [Beeftext](https://github.com/xmichelo/Beeftext).
- **Excluded sites**, and a switch in the toolbar to pause everything on one computer: the icon turns grey.
- Light and dark theme, following the system.

## Installation

Snippext is not in the Chrome Web Store: you load it from a folder. It needs Chrome 126 or later.

1. Download the zip of the [latest release](https://github.com/echidistanti/snippext/releases/latest) and extract it into a folder you will not move: Chrome reads the extension from there. If you prefer Git, clone this repository instead.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder that contains `manifest.json`.
4. Reload the tabs that were already open.

Repeat this on each computer. The extension has the same ID everywhere, so Chrome can sync your combos between them.

**To update**, replace the files in the same folder (or `git pull`), press the reload button of Snippext in `chrome://extensions`, and reload the open tabs. Your combos stay where they are.

## Getting started

1. Click the icon of Snippext in the toolbar, then **Manage combos**.
2. Choose **New combo**, type a keyword and a text, and save.
3. Type the keyword in any page.

**Choose keywords you would never type by accident.** A combo expands the moment its keyword is complete: `sig` would also expand while you are writing *signature*. A symbol in front solves it: `;sig`, `@@`. For the same reason a keyword must not begin with another one: with `;m` in the list, `;mc` can never be reached.

**Or wait for a space.** With *Wait for a space after the keyword* on, in the page with the combos, nothing happens until you type a space, which goes away with the keyword. Then `sig` leaves *signature* alone, and `;m` and `;mc` can live together. The choice is synced, and holds for all the combos.

**If you use Mantice too**, add `chrome.exe` to its excluded applications, otherwise both programs expand the same keyword.

## Variables

A text can contain variables, written `#{name}` or `#{name:parameter}`. They are worked out each time the combo expands.

| Variable | Result |
|---|---|
| `#{cursor}` | Where the caret ends up. |
| `#{clipboard}` | The text on the clipboard. |
| `#{input:Description}` | Asks you for a value. The same description is asked only once per expansion; *Cancel* leaves the keyword as it is. |
| `#{date}` `#{time}` `#{dateTime}` | The current date and time, in the format of the language of Chrome. |
| `#{dateTime:yyyy-MM-dd HH:mm}` | The current date and time in a format of your own. |
| `#{dateTime:+1d-2h:format}` | A shifted date. The units are `y M w d h m s z` (years, months, weeks, days, hours, minutes, seconds, milliseconds), and the sign is mandatory. |
| `#{combo:kw}` `#{upper:kw}` `#{lower:kw}` `#{trim:kw}` | The text of another combo, as it is, in upper or lower case, or without the spaces around it. |

For example, a combo with the keyword `;meet` and this text:

```text
Hi #{input:Name},
shall we meet on #{dateTime:+7d:dddd d MMMM}? #{cursor}
```

asks for a name, writes the date of a week from now, and leaves the caret at the end.

<details>
<summary><strong>Date formats</strong></summary>

| Code | Meaning | Code | Meaning |
|---|---|---|---|
| `d` `dd` | day (7, 07) | `h` `hh` | hour, 12-hour clock if there is an `AP` |
| `ddd` `dddd` | name of the day (Mon, Monday) | `H` `HH` | hour, 24-hour clock |
| `M` `MM` | month (3, 03) | `m` `mm` | minutes |
| `MMM` `MMMM` | name of the month (Mar, March) | `s` `ss` | seconds |
| `yy` `yyyy` | year (26, 2026) | `z` `zzz` | milliseconds |
| `w` `ww` | ISO week number | `AP` `ap` | AM/PM, am/pm |
| `t` | offset from UTC (+01:00) | `'text'` | text to write as it is |

</details>

Inside a variable, `\}` writes a `}` and `\\` writes a `\`. Unknown variables are left in the text as they are.

## Import and export

**Import** reads a combo list of Mantice or of the latest Beeftext (`comboList.json`, format 10). A combo you already have, with the same keyword, is replaced only if the one in the file is more recent. Snippext then tells you what it added, updated and left out.

**Export** writes a list that Mantice and Beeftext can read. It is also the way to keep a backup.

The two libraries are separate: a change in Mantice reaches Snippext at the next import. These variables of Mantice do not exist in a browser, and stay in the text as they are written: `#{key:}`, `#{shortcut:}`, `#{delay:}`, `#{envVar:}` and `#{powershell:}`.

### How much fits

Chrome gives each extension **100 KB** of synced space, with at most **8 KB per combo** and **512** combos and groups. With short texts that is about 300 combos. The page shows how much you are using, and when something does not fit it says so and saves nothing.

## Where it works, and where it does not

It works in ordinary text fields and in rich editors, inside frames too. It has been tested with React fields, ProseMirror, Quill, Lexical, Slate, TinyMCE and the block editor of WordPress, which between them are behind the editors of many sites.

It does not work in:

- **Google Docs**, which draws its text by itself and offers no field to write in;
- the address bar, the pages of Chrome (`chrome://…`), the Chrome Web Store and the PDF viewer, which are closed to extensions;
- **password fields**, on purpose.

Snippets are plain text: no bold, links or images.

## Privacy and permissions

Snippext makes no network requests, and nothing you type or store reaches its author. It looks at the text just before the caret, compares it with your keywords, and forgets it. The details are in the [privacy policy](PRIVACY.md).

| Permission | Why |
|---|---|
| Read and change your data on all websites | To see the keyword you type and replace it, wherever you are. |
| Read data you copy and paste | For `#{clipboard}`, only when a combo that contains it expands. |
| `storage` | To keep your combos, and sync them. |
| `activeTab` | To show the current site, and its switch, when you click the icon. |

A page cannot make your combos expand by itself to read them: only real key presses count.

Your combos live in the storage of Chrome, which is not encrypted, and travel with your Google account if sync is on. **Do not keep passwords in them.**

## Troubleshooting

- **Nothing expands in a tab.** Reload it: tabs that were open before the installation or an update do not have the extension yet.
- **Nothing expands anywhere.** If the icon is grey, Snippext is off on this computer: click it and turn it on.
- **Nothing expands on one site.** Click the icon and check the switch of that site.
- **A text expands twice.** Mantice is expanding it too: see [Getting started](#getting-started).
- **The combos do not reach another computer.** Both need the same Google account, with sync on for extensions in the settings of Chrome.

## Development

There is nothing to build. The logic has a test, which needs only Node:

```bash
node test.mjs
```

```text
manifest.json     permissions, and the public key that keeps the ID of the extension the same everywhere
core.js           matching, variables, dates, import and export: no user interface, ported from Mantice
content.js        runs in the pages: finds the keyword before the caret and puts the text in its place
options.*         the page with the combos
popup.*           the panel under the icon
background.js     turns the icon grey while Snippext is off
style.css         the style of the page and of the panel
icons/            the icon (SVG and PNG) and the icons of the interface
test.mjs          the test of core.js
```

Two choices in `content.js` are worth knowing before changing it:

- **It listens to `beforeinput`, not `input`.** A page can produce trusted `input` events with `execCommand`, and could read the combos one keyword at a time.
- **It inserts text with `document.execCommand`.** It is deprecated, but nothing else keeps <kbd>Ctrl</kbd>+<kbd>Z</kbd> working and is noticed by the editors. Lexical, Slate and (for texts of several lines) WordPress need an event of their own instead: without it, WordPress would show the text and not save it.

## License and credits

[MIT](LICENSE). The combo list format, the variables and the date formats come from [Beeftext](https://github.com/xmichelo/Beeftext) by Xavier Michelon (MIT), by way of [Mantice](https://github.com/echidistanti/mantice). The icons of the interface are from [Lucide](https://lucide.dev) (ISC, see [`icons/LUCIDE-LICENSE`](icons/LUCIDE-LICENSE)).
