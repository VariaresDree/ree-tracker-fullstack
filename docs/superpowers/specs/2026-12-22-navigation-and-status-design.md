# Phase 1: navigation, status and fixes (2026-12-22)

Part of the [approved list](2026-12-22-improvement-list-and-phases.md), items A1 to A7. App only; no server or database change.

## What changes

**Status (A1).** One notice, worked out in one place, shown only when there's something to say:

| When | Notice |
|---|---|
| Offline | Offline, or "Offline · 3 waiting" |
| Device online, server not answering | Reconnecting… |
| The server refused something | 1 didn't sync |
| Online, but changes have waited over 15 seconds | 3 waiting to sync |
| Anything else | nothing |

The 15 seconds matter: every answer waits a moment before it saves, and the notice must not blink through a practice set. It has an icon and words, and opens Account › Offline & sync. A screen reader still hears "Online" and "Offline" as they change.

**Sync in Account (A2).** The full panel lives only there. New switch: **Download questions automatically** (on by default, kept on the device). Off means the saved questions refresh only when you press Refresh. Answers always sync; there's no switch for that.

**Sidebar (A3).** The status card goes; the notice takes its place when needed. Practice shows how many reviews are due, Exams how many sets are new. The numbers come from what Today, Practice and Exams already load. The one new request counts the reviews due again after a session.

**Phone top bar (A4).** Rankings, timer, account. Once the page's title scrolls away, its name replaces "REE.ai". A notice takes that place while it shows.

**Rankings (A5).** "Online" and "Active today" as words on a row's second line. On the Today list, "Active today" is left out, since everyone there is.

**Fixes (A6, A7).** The lesson Contents list no longer scrolls sideways. Weak spots says when confident misses exist but no topic has enough of them, and Confidence and Weak spots link to each other.

## Approaches

- **Notice only when needed (picked),** a better-looking permanent badge, or a full-width bar. A permanent badge still spends a slot on "fine"; a bar pushes the page down each time the connection blinks.
- **Counts from data already loaded (picked),** or the sidebar asking for itself. Asking costs two requests on every open, on a free server.

## Limits

The first download stays under 700,000 bytes. `FEATURES.md` changes in the same pull request. Checked at 375 px and desktop, dark and light.
