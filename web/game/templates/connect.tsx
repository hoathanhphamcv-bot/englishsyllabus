'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { shuffle } from '@/lib/util';
import { speak, type BoardProps, type TemplateDef, type VItem } from '../core';

/* Nối từ: hai cột, bên trái từ tiếng Anh, bên phải nghĩa (kèm ảnh nếu có).
   Kéo từ chấm bên trái sang ô bên phải, hoặc bấm trái rồi bấm phải. Mỗi vòng giao cho một đội. */

const PER_ROUND = 6;
type Line = { x1: number; y1: number; x2: number; y2: number; cls: string };

function Board({ items, api }: BoardProps) {
  const { teams, settings } = api;
  const vocab = useMemo(() => items.filter((x): x is VItem => x.type === 'v' && !!x.meaning && !!x.word), [items]);
  // Chia vòng: mỗi vòng tối đa 6 cặp, không lặp nghĩa trong cùng một vòng
  const [rounds] = useState(() => {
    const pool = shuffle(vocab).slice(0, settings.count || vocab.length);
    const out: VItem[][] = [];
    for (let i = 0; i < pool.length; i += PER_ROUND) out.push(pool.slice(i, i + PER_ROUND));
    if (out.length > 1 && out.at(-1)!.length < 3) { const last = out.pop()!; out[out.length - 1].push(...last); }
    return out;
  });
  const [ri, setRi] = useState(0);
  const round = rounds[ri] || [];
  const [right, setRight] = useState<VItem[]>(() => shuffle(rounds[0] || []));
  const [links, setLinks] = useState<Record<string, string>>({}); // id từ trái → id nghĩa phải
  const [checked, setChecked] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; sx: number; sy: number } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const L = useRef<Record<string, HTMLElement | null>>({});
  const R = useRef<Record<string, HTMLElement | null>>({});
  const team = teams.length ? api.turn : -1;

  // Vẽ lại các đường nối theo vị trí thật của các ô
  const redraw = useCallback(() => {
    const b = box.current?.getBoundingClientRect(); if (!b) return;
    const out: Line[] = [];
    for (const [l, r] of Object.entries(links)) {
      const a = L.current[l]?.getBoundingClientRect(), c = R.current[r]?.getBoundingClientRect(); if (!a || !c) continue;
      const cls = !checked ? 'on' : l === r ? 'ok' : 'no';
      out.push({ x1: a.right - b.left, y1: a.top + a.height / 2 - b.top, x2: c.left - b.left, y2: c.top + c.height / 2 - b.top, cls });
    }
    if (checked) for (const v of round) if (links[v.id] !== v.id) {
      const a = L.current[v.id]?.getBoundingClientRect(), c = R.current[v.id]?.getBoundingClientRect(); if (!a || !c) continue;
      out.push({ x1: a.right - b.left, y1: a.top + a.height / 2 - b.top, x2: c.left - b.left, y2: c.top + c.height / 2 - b.top, cls: 'ans' });
    }
    setLines(out);
  }, [links, checked, round]);
  useLayoutEffect(() => { redraw(); }, [redraw, right]);
  useEffect(() => { addEventListener('resize', redraw); return () => removeEventListener('resize', redraw); }, [redraw]);

  const connect = (l: string, r: string) => {
    if (checked) return;
    setLinks(cur => { const nx = Object.fromEntries(Object.entries(cur).filter(([k, v]) => k !== l && v !== r)); nx[l] = r; return nx; });
    setSel(null); api.sound.tick();
  };
  const tapLeft = (id: string) => { if (checked) return; if (moved.current) { moved.current = false; return; } if (links[id]) { setLinks(cur => { const nx = { ...cur }; delete nx[id]; return nx; }); setSel(id); return; } setSel(s => (s === id ? null : id)); };
  const tapRight = (id: string) => { if (sel) connect(sel, id); };

  // Kéo bằng chuột / ngón tay
  const down = (id: string) => (e: React.PointerEvent) => {
    if (checked) return; e.preventDefault(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const b = box.current!.getBoundingClientRect(); moved.current = false; setDrag({ id, x: e.clientX - b.left, y: e.clientY - b.top, sx: e.clientX, sy: e.clientY });
  };
  const move = (e: React.PointerEvent) => { if (!drag) return; if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) moved.current = true; const b = box.current!.getBoundingClientRect(); setDrag({ ...drag, x: e.clientX - b.left, y: e.clientY - b.top }); };
  const up = (e: React.PointerEvent) => {
    if (!drag) return;
    const hit = Object.entries(R.current).find(([, el]) => { const r = el?.getBoundingClientRect(); return r && e.clientX >= r.left - 12 && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
    if (hit && moved.current) connect(drag.id, hit[0]);
    setDrag(null);
  };

  const all = round.length > 0 && Object.keys(links).length === round.length;
  const check = () => {
    const ok = round.filter(v => links[v.id] === v.id).length;
    setChecked(true); api.mark();
    if (team >= 0 && ok) api.award(team, ok * 50);
    if (ok === round.length) { api.sound.ok(); api.confetti(80); } else if (ok) api.sound.open(); else api.sound.no();
  };
  const next = () => {
    if (ri + 1 >= rounds.length) { api.end(); return; }
    const n = ri + 1; setRi(n); setRight(shuffle(rounds[n])); setLinks({}); setChecked(false); setSel(null);
    if (team >= 0) api.nextTurn();
  };
  const okCount = round.filter(v => links[v.id] === v.id).length;
  const dragFrom = drag && L.current[drag.id]?.getBoundingClientRect();
  const bb = box.current?.getBoundingClientRect();

  if (!rounds.length) return <p className="g-left">Bài chưa có từ vựng kèm nghĩa để nối.</p>;
  return (
    <div className="g-card cn">
      <div className="g-mh">
        <span className="g-chip">Vòng {ri + 1} / {rounds.length}</span>
        <span className="g-chip alt">50 điểm mỗi cặp đúng</span>
        {team >= 0 && <span className="g-who" style={{ ['--tc' as string]: `var(--t${team})` }}>Lượt: {teams[team].name}</span>}
      </div>
      <p className="g-q cn-q">Nối mỗi từ tiếng Anh với nghĩa đúng của nó.</p>
      <div className="cn-board" ref={box} onPointerMove={move} onPointerUp={up} onPointerLeave={() => { setDrag(null); moved.current = false; }}>
        <svg className="cn-lines" aria-hidden="true">
          {lines.map((l, i) => <path key={i} className={l.cls} d={`M${l.x1} ${l.y1} C${(l.x1 + l.x2) / 2} ${l.y1} ${(l.x1 + l.x2) / 2} ${l.y2} ${l.x2} ${l.y2}`} />)}
          {drag && moved.current && dragFrom && bb && <path className="drag" d={`M${dragFrom.right - bb.left} ${dragFrom.top + dragFrom.height / 2 - bb.top} L${drag.x} ${drag.y}`} />}
        </svg>
        <ul className="cn-col">
          {round.map(v => {
            const st = !checked ? (links[v.id] ? 'linked' : '') : links[v.id] === v.id ? 'ok' : 'no';
            return <li key={v.id}>
              <button type="button" ref={el => { L.current[v.id] = el; }} className={'cn-item left ' + st + (sel === v.id ? ' sel' : '')} onClick={() => tapLeft(v.id)} onPointerDown={down(v.id)}>
                <span className="cn-word">{v.word}</span>
                <span className="cn-say" role="button" aria-label={`Nghe ${v.word}`} onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); speak(v.word, v.audio); }}>🔊</span>
                <i className="cn-dot" aria-hidden="true" />
              </button>
            </li>;
          })}
        </ul>
        <ul className="cn-col">
          {right.map(v => {
            const taken = Object.values(links).includes(v.id);
            return <li key={v.id}>
              <button type="button" ref={el => { R.current[v.id] = el; }} className={'cn-item right' + (taken ? ' linked' : '') + (sel && !checked ? ' target' : '')} onClick={() => tapRight(v.id)}>
                <i className="cn-dot" aria-hidden="true" />
                {v.image ? <img src={v.image} alt="" /> : v.emoji ? <span className="cn-emoji" aria-hidden="true">{v.emoji}</span> : null}
                <span>{v.meaning}</span>
              </button>
            </li>;
          })}
        </ul>
      </div>
      {checked && <p className={'g-fb ' + (okCount === round.length ? 'good' : okCount ? 'warn' : 'bad')}>Đúng {okCount} / {round.length} cặp{team >= 0 && okCount ? ` · +${okCount * 50} điểm cho ${teams[team].name}` : ''}. Đường nét đứt là đáp án đúng.</p>}
      <div className="g-acts">
        {!checked && <span className="muted">{Object.keys(links).length} / {round.length} cặp đã nối</span>}
        {!checked && Object.keys(links).length > 0 && <button className="g-link" onClick={() => { setLinks({}); setSel(null); }}>Xóa hết</button>}
        {!checked && <button className="btn g-big" disabled={!all} onClick={check}>Kiểm tra</button>}
        {checked && <button className="btn g-big" autoFocus onClick={next}>{ri + 1 >= rounds.length ? 'Xem kết quả' : 'Vòng tiếp theo'}</button>}
      </div>
    </div>
  );
}

export const connect: TemplateDef = {
  key: 'connect', name: 'Nối từ', source: 'vocab', minItems: 4, teamsMin: 2, teamsMax: 4, usesTimer: false, counts: true, perItem: 1, Board,
  description: 'Kéo nối từ tiếng Anh với nghĩa (hoặc hình) đúng; mỗi vòng 6 cặp, các đội lần lượt chơi.',
  rules: ['Mỗi vòng có tối đa 6 cặp, giao cho một đội.', 'Kéo từ chấm bên trái sang nghĩa bên phải (hoặc bấm từ rồi bấm nghĩa). Bấm lại từ đã nối để nối lại.', 'Nối xong bấm Kiểm tra: mỗi cặp đúng +50 điểm; đáp án đúng hiện bằng nét đứt.', 'Hết các vòng: đội nhiều điểm nhất thắng.'],
};
