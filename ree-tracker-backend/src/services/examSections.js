// src/services/examSections.js
//
// The sections of the assigned-exam lists (Admin › Assigned exams ›
// Sections): shared by every subject, in the admin's order. A section's mode
// is how its sets start for learners (timed, or untimed practice); changing it
// re-sorts their stored kind too. A section holding sets is deleted only once
// they are moved to another.

'use strict';

const prisma = require('../config/db');
const { AssignedExamError } = require('./assignedExams');
const { sectionKey, kindForSection } = require('./examPlacement');

const SELECT = { id: true, name: true, mode: true, sortOrder: true };

/** Every section in order, each with how many sets it holds. */
async function list() {
    const rows = await prisma.examSection.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { ...SELECT, _count: { select: { exams: true } } } });
    return rows.map(({ _count, ...s }) => ({ ...s, sets: _count.exams }));
}

/** The sections in order, as the learners' list needs them. */
const listPlain = () => prisma.examSection.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: SELECT });

async function assertFree(name, exceptId = null) {
    const clash = await prisma.examSection.findUnique({ where: { normKey: sectionKey(name) }, select: { id: true } });
    if (clash && clash.id !== exceptId) throw new AssignedExamError(409, 'A section already has that name.');
}

async function create({ name, mode }) {
    await assertFree(name);
    const last = await prisma.examSection.aggregate({ _max: { sortOrder: true } });
    return prisma.examSection.create({
        data: { name: name.trim().replace(/\s+/g, ' '), normKey: sectionKey(name), mode, sortOrder: (last._max.sortOrder ?? -1) + 1 },
        select: SELECT,
    });
}

async function find(id, client = prisma) {
    const s = await client.examSection.findUnique({ where: { id }, select: SELECT });
    if (!s) throw new AssignedExamError(404, 'That section isn’t there any more.');
    return s;
}

/** Rename, or change how its sets start (their stored kind follows). */
async function update(id, { name, mode }) {
    await find(id);
    if (name !== undefined) await assertFree(name, id);
    return prisma.$transaction(async (tx) => {
        const saved = await tx.examSection.update({
            where: { id },
            data: {
                ...(name !== undefined ? { name: name.trim().replace(/\s+/g, ' '), normKey: sectionKey(name) } : {}),
                ...(mode !== undefined ? { mode } : {}),
            },
            select: SELECT,
        });
        if (mode !== undefined) await tx.assignedExam.updateMany({ where: { sectionId: id }, data: { kind: kindForSection(saved) } });
        return saved;
    });
}

/** The sections in a new order: every section's id, each once. */
async function reorder(ids) {
    const all = await prisma.examSection.findMany({ select: { id: true } });
    const known = new Set(all.map((s) => s.id));
    if (ids.length !== known.size || new Set(ids).size !== ids.length || !ids.every((id) => known.has(id))) {
        throw new AssignedExamError(409, 'The sections changed meanwhile. Reload and try again.');
    }
    await prisma.$transaction(ids.map((id, i) => prisma.examSection.update({ where: { id }, data: { sortOrder: i } })));
    return list();
}

/** Delete a section; its sets go to `moveTo` first (required when it holds any). */
async function remove(id, moveTo = null) {
    await find(id);
    const sets = await prisma.assignedExam.count({ where: { sectionId: id } });
    if (sets > 0 && !moveTo) throw new AssignedExamError(409, `It holds ${sets} ${sets === 1 ? 'set' : 'sets'}. Pick a section to move ${sets === 1 ? 'it' : 'them'} to first.`);
    if (moveTo === id) throw new AssignedExamError(422, 'Pick another section to move its sets to.');
    await prisma.$transaction(async (tx) => {
        if (sets > 0) {
            const target = await find(moveTo, tx);
            await tx.assignedExam.updateMany({ where: { sectionId: id }, data: { sectionId: target.id, kind: kindForSection(target) } });
        }
        await tx.examSection.delete({ where: { id } });
    });
    return { moved: sets };
}

module.exports = { list, listPlain, create, update, reorder, remove };
