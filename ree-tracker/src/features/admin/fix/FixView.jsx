// Admin › Question bank › Fix: how much of the bank is checked, then one tool at
// a time (?fix=): the questions to settle, another AI's second opinion, and the
// checks of how answers are stored. They were three long cards one after another.
import { useState } from 'react';
import { SegmentedControl } from '../../../components/ui';
import { useOpened } from '../../../hooks/useOpened';
import useTabParam from '../../../hooks/useTabParam';
import AnswerPositions from '../AnswerPositions';
import KeyCheck from '../KeyCheck';
import FixWithAI from '../exchange/FixWithAI';
import BankCheck from './BankCheck';

const TOOLS = ['settle', 'ai', 'stored'];

export default function FixView({ onSaved }) {
  const [tool, setTool] = useTabParam(TOOLS, 'settle', 'fix');
  const opened = useOpened(tool);
  const [toSettle, setToSettle] = useState(null);
  // The check has listed more: read the list afresh.
  const [listed, setListed] = useState(0);
  return (
    <>
      <BankCheck onListed={() => setListed((k) => k + 1)} />
      <SegmentedControl label="Fixing tool" value={tool} onChange={setTool} options={[
        { value: 'settle', label: toSettle ? `To settle (${toSettle.toLocaleString()})` : 'To settle' },
        { value: 'ai', label: 'Another AI' },
        { value: 'stored', label: 'How it’s stored' },
      ]} />
      {/* Hidden, not removed: a pasted reply or ticks half done stay. */}
      {opened.has('settle') && <div hidden={tool !== 'settle'}><KeyCheck key={listed} onTotal={setToSettle} /></div>}
      {opened.has('ai') && <div hidden={tool !== 'ai'}><FixWithAI onSaved={onSaved} /></div>}
      {opened.has('stored') && <div hidden={tool !== 'stored'}><AnswerPositions /></div>}
    </>
  );
}
