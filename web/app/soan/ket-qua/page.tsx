'use client';
import { PageHead } from '@/components/PageHead';
import { useClassNames } from '@/lib/danhmuc';
import { useState } from 'react';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { fmtDate, fold } from '@/lib/util';
import type { Game, Grade, Lesson, Session } from '@/lib/types';
import { useMe } from '@/components/Auth';
import { Loading, Msg } from '@/components/ui';

export default function Results() {
  const me = useMe();
  const { data, error, reload } = useLoad(async () => {
    const [sessions, lessons, games, grades] = await Promise.all([
      must(sb.from('game_sessions').select('*').order('played_at', { ascending: false }).limit(1000)),
      must(sb.from('lessons').select('id,grade_id,unit,title')),
      must(sb.from('games').select('id,title,owner_id')),
      must(sb.from('grades').select('*')),
    ]);
    return { sessions: sessions as Session[], lessons: lessons as Lesson[], games: games as Game[], grades: grades as Grade[] };
  }, []);
  const [cls, setCls] = useState('');
  const known = useClassNames();
  const [lid, setLid] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [msg, setMsg] = useState('');
  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  const { sessions, lessons, games, grades } = data;
  const lname = (id: string | null) => { const l = lessons.find(x => x.id === id); return l ? `${grades.find(g => g.id === l.grade_id)?.name || ''} · Unit ${l.unit}` : '—'; };
  const rows = sessions.filter(s =>
    (!cls || fold(s.class_name || '').includes(fold(cls))) && (!lid || s.lesson_id === lid) &&
    (!from || s.played_at >= from) && (!to || s.played_at.slice(0, 10) <= to));
  const del = async (s: Session) => { if (!confirm('Xóa kết quả trận này?')) return; const { error: e } = await sb.from('game_sessions').delete().eq('id', s.id); setMsg(e ? e.message : 'Đã xóa.'); reload(); };
  const classes = [...new Set([...known, ...(sessions.map(s => s.class_name).filter(Boolean) as string[])])];

  return (
    <main className="wrap page stack">
      <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Kết quả trận' }]} title="Kết quả trận đấu" icon="trophy" tone="#e0730b" sub="Các trận đã chơi trên lớp: lọc theo lớp, bài, ngày." />
      <div className="card g4">
        <label className="f">Lớp<input className="in" list="cls" value={cls} onChange={e => setCls(e.target.value)} placeholder="Ví dụ: 8A1" /><datalist id="cls">{classes.map(c => <option key={c} value={c} />)}</datalist></label>
        <label className="f">Bài<select className="in" value={lid} onChange={e => setLid(e.target.value)}><option value="">Tất cả</option>{lessons.map(l => <option key={l.id} value={l.id}>{lname(l.id)}: {l.title}</option>)}</select></label>
        <label className="f">Từ ngày<input className="in" type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label className="f">Đến ngày<input className="in" type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      </div>
      <Msg text={msg} />
      <p className="muted" style={{ margin: 0 }}>{rows.length} trận</p>
      {!rows.length ? <p className="empty">Chưa có trận nào khớp bộ lọc.</p> :
        <div className="scroll"><table className="t">
          <thead><tr><th>Thời gian</th><th>Lớp</th><th>Bài</th><th>Trò chơi</th><th>Tỉ số</th><th>Thắng</th><th className="n">Lượt</th><th /></tr></thead>
          <tbody>{rows.map(s => {
            const best = Math.max(...s.teams.map(t => t.score)); const w = s.teams.filter(t => t.score === best);
            return <tr key={s.id}><td>{fmtDate(s.played_at)}</td><td>{s.class_name || '—'}</td><td>{lname(s.lesson_id)}</td><td>{games.find(g => g.id === s.game_id)?.title || '—'}</td>
              <td>{s.teams.map(t => `${t.name} ${t.score}`).join(' – ')}</td><td>{!s.teams.length ? '—' : w.length > 1 ? 'Hòa' : w[0].name}</td><td className="n">{s.tiles_played ?? ''}</td>
              <td>{(me?.isAdmin || me?.canEdit(games.find(g => g.id === s.game_id)?.owner_id)) && <button className="btn danger small" onClick={() => del(s)}>Xóa</button>}</td></tr>;
          })}</tbody>
        </table></div>}
    </main>
  );
}
