'use client';
import { useEffect, useState } from 'react';
import { CAT } from '@/lib/types';
import { blankify, Passage, type QItem } from '../core';

export const LET = 'ABCD';

/** Đáp án điền từ: chấp nhận nhiều đáp án cách nhau bởi | hoặc / , không phân biệt hoa thường */
export function fillOk(q: QItem, text: string) {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]$/, '');
  return (q.answerText || '').split(/[|/]/).map(norm).filter(Boolean).includes(norm(text));
}
export const rightText = (q: QItem) => q.kind === 'fill' ? (q.answerText || '').split(/[|/]/)[0] : q.options && q.answer != null ? `${LET[q.answer]}. ${q.options[q.answer]}` : '';
export const catLabel = (q: QItem) => q.kind === 'speak' ? 'Thử thách nói' : (CAT[q.category] || q.category || 'Câu hỏi');

/** Phần thân câu hỏi: đoạn văn, đề, phương án / ô điền. Cha quyết định đúng sai. */
export function QBody({ q, wrong, right, reveal, locked, onPick, onFill }: {
  q: QItem; wrong: number[]; right: number | null; reveal: boolean; locked: boolean;
  onPick: (k: number) => void; onFill: (t: string) => void;
}) {
  const [text, setText] = useState('');
  useEffect(() => setText(''), [q.id]);
  // Phím tắt 1–4 / A–D
  useEffect(() => {
    if (locked || (q.kind !== 'mcq' && q.kind !== 'tf')) return;
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
      if (k >= 0 && q.options && k < q.options.length && !wrong.includes(k)) { e.preventDefault(); onPick(k); }
    };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  }, [q, locked, wrong, onPick]);

  const long = (q.options || []).some(o => o.length > 40);
  return <>
    {q.passage && <Passage q={q} />}
    {q.kind === 'speak'
      ? <p className="g-q">{q.prompt}</p>
      : <p className="g-q">{q.prompt ? blankify(q.prompt) : `Chọn đáp án đúng cho chỗ trống${q.no ? ` (${q.no})` : ''}`}</p>}
    {(q.kind === 'mcq' || q.kind === 'tf') && q.options && (
      <div className={'g-opts' + (long ? ' one' : '')}>
        {q.options.map((o, k) => {
          const cls = right === k ? 'ok' : wrong.includes(k) ? 'no' : reveal && q.answer === k ? 'ans' : '';
          return <button key={k} className={'g-opt ' + cls} disabled={locked || wrong.includes(k)} onClick={() => onPick(k)}><b>{LET[k]}</b><span>{o}</span></button>;
        })}
      </div>)}
    {q.kind === 'fill' && (
      <form className="row" onSubmit={e => { e.preventDefault(); if (text.trim() && !locked) { onFill(text); setText(''); } }}>
        <input className="g-input" style={{ flex: 1 }} value={text} disabled={locked} placeholder="Gõ đáp án của đội…" onChange={e => setText(e.target.value)} autoFocus />
        <button className="btn g-big" disabled={locked || !text.trim()}>Kiểm tra</button>
        {reveal && <p className="g-fb good" style={{ width: '100%' }}>Đáp án: {rightText(q)}</p>}
      </form>)}
  </>;
}
