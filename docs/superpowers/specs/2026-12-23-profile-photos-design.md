# Profiles and pictures, part 2: learners' own photos

Phase 4 of the [improvement list](2026-12-22-improvement-list-and-phases.md): E3, E4 and E5, on top of [part 1](2026-12-23-profiles-design.md).

## The owner's rule

A learner's photo shows at once, with no approval. An admin can remove one afterwards, which puts the default picture back.

## What people get

- **Your own photo:** choose one, drag and zoom it in a circle, use it. The device crops it to 192 pixels and makes a new JPEG, so the location and camera details in the original never leave it.
- **Report** on another learner's card: their picture, name, or bio and school.
- **Admin › Learners › Profiles:** every posted photo, newest first, with reported profiles at the top. **Remove photo**, **Clear bio and school**, or **Keep**.
- **The learner is told** on Today and in Account when a photo was removed. Picking another picture clears it.

## Rules

- The server takes a 192 by 192 JPEG of at most 40 kB, read from its bytes, and takes out any details block before keeping it (Safari adds one even to a picture it drew itself).
- One photo per learner. Posting another, or choosing a drawn picture, deletes the last one from the server.
- The address is random. A browser may keep a photo for a day; the app's offline store never does. A removed photo stops being served at once, so a browser that already showed it may keep it until the day is up.
- Who reported a profile is never sent to its owner, in the app or in their data export. One report per person per profile.

## How

- `ProfilePhoto` and `ProfileReport` tables and `User.photoRemovedAt` (additive, with row-level security). Photos are read from the database each time, never kept in server memory: a kept copy could outlive its removal.
- `/photos/<id>.jpg` on the app's own address passes to the API, as `/figures` does, without its year-long caching.

## Approaches

- **Crop on the device (picked), or on the server.** On the device, the full photo and its details never travel, and the server needs no image library.
- **A table in the database (picked), or a storage bucket.** Under 2 MB for the whole class. Past about 100 MB, move the bytes.
