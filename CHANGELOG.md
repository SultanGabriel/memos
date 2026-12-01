# Changelog

Changes specific to this personal fork of Memos. Fork release tags use `v0.x.x`, independently of upstream's release versions.

Add upcoming changes under **Unreleased**, then move them into a new version section when tagging a release. Keep the newest release first and group entries under Added, Changed, or Fixed as needed.

## Unreleased
### Brief 
- **Tables**, a standalone spreadsheet editor for inventories, expense logs, checklists, and similar lists.

### Added

#### Tables

This fork adds **Tables**, a standalone spreadsheet editor for inventories, expense logs, checklists, and similar lists.

| What you can do | How |
| --- | --- |
| Create a table | Sign in, open **Tables** in the Memos sidebar, and select **New table**. |
| Browse and reopen tables | Select **Active** or **Archived** on the Tables page. Each card shows the title, description, and last update time. Select a card to open it. |
| Rename or describe a table | Edit the title and description in the sidebar while the table is open. |
| Edit and navigate cells | Click a cell to edit it. Use the arrow keys to move around the grid and Tab to move to the next cell. |
| Select a range | Drag across cells. Use row or column headers to select whole rows or columns. |
| Copy and paste | Select cells and use your usual copy and paste shortcuts. Select a destination cell or range before pasting. |
| Fill neighboring cells | Select a cell or range, then drag the fill handle to repeat the selected values into adjacent cells. |
| Insert rows | Right-click a cell and choose **Add row above** or **Add row below**. |
| Insert columns | Right-click a cell and choose **Add column left** or **Add column right**. |
| Resize columns | Drag a column edge or use **Resize column** in the right-click menu. Start on a selected column to give every selected column the same width. |
| Resize rows | Drag a row’s bottom edge or use **Resize row** in the right-click menu. Start on a selected row to give every selected row the same height. |
| Delete rows or columns | Right-click a cell or selected range and choose **Delete selected row(s)** or **Delete selected column(s)**. Each table keeps at least one row and one column. |
| Clear cells | Right-click a cell or selected range and choose **Clear selected cells**. |
| Undo or redo | Use the **Undo** and **Redo** buttons above the grid. Cell edit history resets when you add or delete rows or columns, or reopen the table. |
| Autosave | Pause after editing. The sidebar status shows when changes are saved. |
| Save or retry immediately | Select **Save** beside the status, or **Retry save** after a failed save. If another session saved a newer version, **Reload table** opens that version. |
| Export CSV, JSON, or Excel | Open **Download** under **Table actions** and choose **CSV**, **JSON**, or **XLSX**. |
| Print | Select **Print** under **Table actions** to open the browser’s print dialog. |
| Change the grid theme | Open **Theme** and choose **App colors**, **Paper**, or **Slate**. The choice applies to the spreadsheet editor. |
| Archive or restore | Use **Archive table** in the editor or **Archive** on a list card. Open **Archived** and choose **Restore** to return it to the active list. |
| Delete a table | Choose **Delete table** in the editor or **Delete** on a list card, then confirm permanent deletion. |

Each table has one sheet and starts with 100 rows and 26 columns. Cells can hold text, numbers, true or false values, and blanks.
Tables are available on SQLite, MySQL, and PostgreSQL.

#### PLANNED
- More themes based on terminal colors, i'll provide colors, app wide, they shall be in __SX__AgentBrief under TerminalThemes as following
  -         
[colors.primary]
foreground = "#bfbdb6"
background = "#0b0e14"

[colors.cursor]
text = "#0b0e14"
cursor = "#bfbdb6"

[colors.selection]
text = "#bfbdb6"
background = "#1b3a5b"

[colors.normal]
black = "#1e232b"
red = "#ea6c73"
green = "#7fd962"
yellow = "#f9af4f"
blue = "#53bdfa"
magenta = "#cda1fa"
cyan = "#90e1c6"
white = "#c7c7c7"

[colors.bright]
black = "#686868"
red = "#f07178"
green = "#aad94c"
yellow = "#ffb454"
blue = "#59c2ff"
magenta = "#d2a6ff"
cyan = "#95e6cb"
white = "#ffffff"

and will have to be converted to proper style files that memos can use and we can provide here

- memos sidebar, add a way to make it small practically collapse, also make the browse home and explrore select show by default in the bar too not only in the dropdown when clicking that main element there as well as the spaces thingy
- memos memo better tree mode for tags, like atleast sort by cound and a way to have them auto expanded
- fixme adapt git tags: use the memos version but add a -sultan or some thing at the end sultan-enhancements instead of our own shit
- add sultan enhanced p tag atleast or thing at the bottom of expanded sidebar :)

## v0.1.0 — 2026-10-14

### Added

- A dedicated Rich Editor page for existing memos, built with CodeMirror and available from the memo header and action menu.
- Markdown live preview for formatted text, tables, images, links, and code blocks, plus highlighted Memos tags.
- Optional Vim keybindings, search and replace, and Markdown folding.
- Manual saving with the Save button or Ctrl/Cmd+S, configurable autosave, save status, and warnings before leaving with unsaved changes.
- Editor preferences for font size, content width, line height, line numbers, wrapping, indentation, spellcheck, and live preview.
- Optional column guide, whitespace indicators, active-line and selection-match highlighting, bracket matching and closing, and scrolling past the end.
- A status bar with cursor position, selection length, heading breadcrumbs, optional word and character counts, and Vim mode.
- Browser-local editor preferences that persist across visits and synchronize between tabs.

### Changed

- Memo headers and action menus now offer an “Open in Rich Editor” shortcut for memos the current user can manage, including archived memos in the action menu.
- The Rich Editor saves memo content only, preserving other memo fields and edits made while a save is in progress.
