// What keeps a module pack from going in, grouped by item (PackImport, PackBatch).
import { groupProblems, plainProblem } from '../examMath';

export default function Problems({ problems }) {
  const groups = groupProblems(problems);
  return (
    <div role="alert" className="flex flex-col gap-2 text-sm">
      <p className="font-semibold text-[var(--accent-danger)]">Nothing can go in until {problems.length === 1 ? 'this is' : `these ${problems.length} are`} fixed in the pack:</p>
      <ul aria-label="Problems" className="flex flex-col gap-2 text-textMain">
        {groups.map((g) => (g.ref === null
          ? g.lines.map((line) => <li key={line}>{plainProblem(line)}</li>)
          : (
            <li key={g.ref} className="flex flex-col gap-0.5">
              <span className="font-semibold">Item {g.ref}</span>
              <ul className="list-disc pl-5">{g.lines.map((line) => <li key={line}>{plainProblem(line)}</li>)}</ul>
            </li>
          )))}
      </ul>
    </div>
  );
}
