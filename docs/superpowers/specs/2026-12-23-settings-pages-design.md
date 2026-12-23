# Settings in short pages: design

Phase 1 of the approved [list](2026-12-23-library-admin-settings-and-speed.md) (D1 to D3).

**Why:** Settings was one page of eleven sections: 7,233 px on a phone, about eight and a half screens, with a sideways strip of
links to find your way.

## What changes

- **Six short pages.** On a phone, Settings opens on a list, and each row opens its page, with a way back. On a desktop the list
  stays beside the page.

  | Page | Holds |
  |---|---|
  | You | Profile, exam plan |
  | Look | Theme, background |
  | Alerts and privacy | Notifications, who sees you online |
  | Offline and storage | Question pack, sync, space, where data lives |
  | Your data | Backup, restore, delete analytics |
  | Sign-in | Password, log out, delete account, about this app |

- **Each row says something useful:** days to the exam, the theme, the address you sign in with.
- **What isn't a setting moved:** achievements and the certificate to Progress › Overview, your reports to Library › Notebook. The
  placement test is already on Practice. The list keeps a line to each for now.
- **Save shows only when there's something to save.**

## What stays

- Every old link: `/account#offline` opens Offline and storage at that section. `#achievements`, `#reports` and `#placement` go to
  where those are now.
- What's typed on one page is still there after a look at another.

## Approaches

- **Pages by `#section` (picked), or by a path each (`/account/offline`).** The `#` links are in the app, in the notices already
  on people's phones and in the tests. They keep working with no redirects.
- **A list, then a page (picked), or a strip of tabs.** Six names don't fit across a phone. A strip is what hid them before.
