// Whether the reminder offer (components/NotificationOptIn) is still owed. It
// shows once. The first round (before 2026-12-17) told browser learners the
// reminder was the phone app's and never signed them up, so it is offered once
// more; `promptedForOptIn` held `true` then, and holds the round since.
export const OPT_IN_ROUND = 2;
export const owesOptIn = (notifications) => notifications?.promptedForOptIn !== OPT_IN_ROUND && !notifications?.dailyReminderEnabled;
