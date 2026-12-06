'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useLoad } from '@/lib/useLoad';
import { loadGame } from '@/lib/gameData';
import { pickBalanced, type QItem, type VItem } from '@/game/core';
import { QBody, catLabel } from '@/game/templates/common';
import { buildVocab, type VMode } from '@/game/templates/vocab';
import { TEMPLATES } from '@/game/registry';
import { Icon } from '@/components/Icon';
import { plainBlank } from '@/lib/util';

const MODES: Record<string, VMode[]> = { flashcard: ['meaning', 'word'], matching: ['word', 'meaning'], hangman: ['spell'] };
type St = { wrong: number[]; right: number | null; done: boolean };
const fresh = (): St => ({ wrong: [], right: null, done: false });

/** Tự luyện một mình trên điện thoại: lần lượt từng câu A–D, xem giải thích, điểm cuối bài, làm lại câu sai */
export default function Practice() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useLoad(() => loadGame(id), [id]);
  const [n, setN] = useState(15);
  const [name, setName] = useState('');
  const [list, setList] = useState<QItem[] | null>(null);
  const [i, setI] = useState(0);
  const [st, setSt] = useState<St>(fresh);
  const [wrongs, setWrongs] = useState<QItem[]>([]);
  const [score, setScore] = useState(0);
  useEffect(() => { try { setName(localStorage.getItem('luyen-ten') || ''); } catch { /* bỏ qua */ } }, []);

  if (error || data?.error) return <main className="game luyen"><p className="empty">{error || data?.error} <Link href="/">Về trang chủ</Link></p></main>;
  if (!data) return <main className="game luyen"><p className="muted" style={{ padding: 24 }}>Đang tải bài luyện…</p></main>;
  const open = id.startsWith('demo-') || data.game?.practice;
  if (!open) return <main className="game luyen"><div className="lu-card" style={{ textAlign: 'center' }}><h1>Link tự luyện đã đóng</h1><p className="muted">Thầy/cô chưa mở hoặc đã tắt bài luyện này.</p><Link className="btn" href="/">Về trang chủ</Link></div></main>;
  if (data.settings.url) return <div className="html-game"><div className="hg-bar"><Link href="/">← Trang chủ</Link></div><iframe src={data.settings.url} title={data.title} allow="fullscreen; autoplay" allowFullScreen /></div>;
  if (data.key === 'wordwall') return <main className="game luyen"><div className="lu-card" style={{ textAlign: 'center' }}><h1>Wordwall</h1><p className="muted">Trò này chỉ chơi được khi thầy/cô đã dán mã nhúng Wordwall vào bài.</p><Link className="btn" href="/">Về trang chủ</Link></div></main>;
  const def = TEMPLATES[data.key];
  const isVocab = def?.source === 'vocab';
  const max = isVocab ? data.items.length * (MODES[data.key]?.length || 1) : data.items.length;

  const make = (count: number) => isVocab
    ? buildVocab(data.items.filter((x): x is VItem => x.type === 'v' && !!x.meaning), MODES[data.key] || ['meaning'], count).map(x => x.q)
    : pickBalanced(data.items.filter((x): x is QItem => x.type === 'q' && x.kind === 'mcq'), count);
  const start = (qs: QItem[]) => { setList(qs); setI(0); setSt(fresh()); setWrongs([]); setScore(0); try { localStorage.setItem('luyen-ten', name); } catch { /* bỏ qua */ } };

  // Màn hình bắt đầu
  if (!list) return (
    <main className="game luyen">
      <div className="lu-card stack" style={{ gap: 16 }}>
        <span className="chip" style={{ justifySelf: 'start' }}><Icon name="phone" size={14} />Tự luyện</span>
        <h1>{data.title}</h1>
        <p className="muted" style={{ margin: 0 }}>{data.subtitle}</p>
        <label className="f">Tên em (không bắt buộc)<input className="in" value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="Ví dụ: Lan 8A1" /></label>
        <label className="f">Số câu<select className="in" value={Math.min(n, max)} onChange={e => setN(+e.target.value)}>
          {[10, 15, 20, 30].filter(x => x < max).map(x => <option key={x} value={x}>{x} câu</option>)}<option value={max}>Tất cả ({max} câu)</option></select></label>
        <button className="btn g-big" onClick={() => start(make(Math.min(n, max)))} disabled={!max}><Icon name="play" size={20} />Bắt đầu</button>
      </div>
    </main>
  );

  const q = list[i];
  const finished = i >= list.length;
  if (finished) {
    const pct = Math.round((score / list.length) * 100);
    const msg = pct >= 90 ? 'Xuất sắc!' : pct >= 70 ? 'Làm tốt lắm!' : pct >= 50 ? 'Khá rồi, cố thêm chút nữa!' : 'Luyện thêm một lượt nhé!';
    return (
      <main className="game luyen">
        <div className="lu-card stack" style={{ gap: 14, textAlign: 'center' }}>
          <div className="lu-score" style={{ ['--p' as string]: pct }}><b>{score}/{list.length}</b><small>{pct}%</small></div>
          <h1 style={{ margin: 0 }}>{msg}</h1>
          {name && <p className="muted" style={{ margin: 0 }}>{name} · {data.title}</p>}
          {wrongs.length > 0 && <div className="stack" style={{ textAlign: 'left', gap: 8 }}>
            <b>Các câu cần xem lại</b>
            {wrongs.map(w => <div key={w.id} className="lu-wrong"><span>{w.prompt || plainBlank(w.passage || '') || 'Đoạn văn: chọn đáp án cho chỗ trống'}</span><b>Đáp án: {w.options?.[w.answer ?? 0]}</b></div>)}
          </div>}
          <div className="row" style={{ justifyContent: 'center' }}>
            {wrongs.length > 0 && <button className="btn" onClick={() => start(wrongs)}><Icon name="reset" size={18} />Làm lại {wrongs.length} câu sai</button>}
            <button className="btn ghost" onClick={() => start(make(Math.min(n, max)))}>Làm lượt mới</button>
          </div>
        </div>
      </main>
    );
  }

  const pick = (k: number) => {
    if (st.done) return;
    if (k === q.answer) { setScore(s => s + 1); setSt({ wrong: [], right: k, done: true }); }
    else { setWrongs(w => [...w, q]); setSt({ wrong: [k], right: null, done: true }); }
  };
  const next = () => { setI(x => x + 1); setSt(fresh()); };

  return (
    <main className="game luyen">
      <div className="lu-top">
        <span className="small muted">{data.title}</span>
        <div className="lu-prog" aria-hidden="true"><i style={{ width: `${(i / list.length) * 100}%` }} /></div>
        <div className="row between small"><b>Câu {i + 1} / {list.length}</b><span className="chip ok"><Icon name="check" size={14} />{score} đúng</span></div>
      </div>
      <div className="lu-card stack" style={{ gap: 12 }}>
        <div className="row small"><span className="g-chip">{catLabel(q)}</span><span className="g-chip alt">{q.points} điểm</span></div>
        <QBody q={q} wrong={st.wrong} right={st.right} reveal={st.done} locked={st.done} onPick={pick} onFill={() => {}} />
        {st.done && <p className={'g-fb ' + (st.right != null ? 'good' : 'bad')}>{st.right != null ? 'Chính xác!' : `Chưa đúng. Đáp án: ${q.options?.[q.answer ?? 0]}`}</p>}
        {st.done && q.explanation && <p className="g-ex">{q.explanation}</p>}
        {st.done && <button className="btn g-big" autoFocus onClick={next}>{i + 1 < list.length ? 'Câu tiếp theo' : 'Xem kết quả'}</button>}
      </div>
    </main>
  );
}
