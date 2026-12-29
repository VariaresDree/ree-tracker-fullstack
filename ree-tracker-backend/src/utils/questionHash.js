'use strict';

const { Prisma } = require('@prisma/client');

/** A question as it stands, in an md5: a finding holds until this changes. */
const HASH_SQL = (alias) => {
    const col = (name) => Prisma.raw(`"${alias}"."${name}"`);
    return Prisma.sql`md5(coalesce(${col('text')}, '') || chr(31) || array_to_string(${col('options')}, chr(31)) || chr(31)
                   || coalesce(${col('answer')}, '') || chr(31) || coalesce(${col('fixedExplanation')}, ''))`;
};

module.exports = { HASH_SQL };
