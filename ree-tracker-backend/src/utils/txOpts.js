// Array transactions take the same budget as interactive ones. Prisma's 5 s
// default is too short at about 180 ms a query from Render to Supabase.
const TX_OPTS = { maxWait: 5_000, timeout: 30_000 };

module.exports = { TX_OPTS };
