'use client';
import { PageHead } from '@/components/PageHead';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { newLessonId } from '@/lib/util';
import { unitNames } from '@/lib/units';
import type { Game, Grade, Lesson, Template } from '@/lib/types';
import { Loading, Msg } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { OwnerChip, loadNames, useMe } from '@/components/Auth';

export default function Dashboard() {
  const router = useRouter();
  const me = useMe();
  const { data, error } = useLoad(async () => {
    const [grades, lessons, games, templates, qs, vs, names] = await Promise.all([
      must(sb.from('grades').select('*').order('sort_order').order('name')),
      must(sb.from('lessons').select('id,grade_id,unit,title,published,owner_id').order('unit')),
      must(sb.from('games').select('id,lesson_id,template_key,title,item_filter')),
      must(sb.from('game_templates').select('*')),
      must(sb.from('questions').select('lesson_id,kind')),
      must(sb.from('vocab_items').select('lesson_id')),
      loadNames(),
    ]);
    return { grades: grades as Grade[], lessons: lessons as Lesson[], games: games as Game[], templates: templates as Template[], qs: qs as { lesson_id: string; kind: string }[], vs: vs as { lesson_id: string }[], names };
  }, []);
  const [adding, setAdding] = useState<string | null>(null);
  const [unit, setUnit] = useState(1);
  const [title, setTitle] = useState('');
  const [msg, setMsg] = useState<{ t: string; k?: 'ok' | 'err' }>({ t: '' });

  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  const { grades, lessons, games, templates, qs, vs, names } = data;
  const mine = (o?: string | null) => !!me?.canEdit(o);
  const nq = (lid: string) => qs.filter(q => q.lesson_id === lid).length;
  const nv = (lid: string) => vs.filter(v => v.lesson_id === lid).length;
  const ng = (lid: string) => games.filter(g => g.lesson_id === lid).length;
  // Việc dở dang
  const todo: { href: string; text: string }[] = [];
  lessons.filter(l => mine(l.owner_id)).forEach(l => {
    if (!nq(l.id) && !nv(l.id)) todo.push({ href: `/soan/bai/${l.id}`, text: `Unit ${l.unit}: ${l.title} — chưa có nội dung` });
    else if (!ng(l.id)) todo.push({ href: `/soan/bai/${l.id}/tro-choi/moi`, text: `Unit ${l.unit}: ${l.title} — có nội dung nhưng chưa có trò chơi` });
  });
  games.filter(g => mine(g.owner_id)).forEach(g => {
    const t = templates.find(x => x.key === g.template_key); if (!t) return;
    const have = t.content_source === 'vocab' ? nv(g.lesson_id) : qs.filter(q => q.lesson_id === g.lesson_id && t.content_kinds.includes(q.kind) && (!g.item_filter?.kinds?.length || g.item_filter.kinds.includes(q.kind))).length;
    if (have < t.min_items) todo.push({ href: `/soan/bai/${g.lesson_id}/tro-choi/${g.id}`, text: `${g.title}: mới có ${have}/${t.min_items} mục nội dung` });
  });

  const startAdd = (g: Grade) => {
    const used = lessons.filter(l => l.grade_id === g.id).map(l => l.unit);
    const u = Array.from({ length: 20 }, (_, i) => i + 1).find(n => !used.includes(n)) || 1;
    setAdding(g.id); setUnit(u); setTitle(unitNames(g.curriculum, g.short)?.[u - 1] || ''); setMsg({ t: '' });
  };
  const create = async (g: Grade) => {
    if (!title.trim()) { setMsg({ t: 'Hãy nhập tên bài.', k: 'err' }); return; }
    const id = newLessonId(); const num = Number(g.short);
    const { error: e } = await sb.from('lessons').insert({ id, grade_id: g.id, grade: Number.isInteger(num) && num >= 1 && num <= 12 ? num : null, unit, title: title.trim(), summary: '', published: true });
    if (e) setMsg({ t: 'Không tạo được bài: ' + e.message, k: 'err' }); else router.push(`/soan/bai/${id}`);
  };

  return (
    <main className="wrap page stack" style={{ gap: 26 }}>
      <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Tổng quan' }]} title="Tổng quan soạn bài" icon="board"
        sub={`${grades.length} khối · ${lessons.length} bài · ${games.length} trò chơi · ${vs.length} từ vựng · ${qs.length} câu hỏi`}
        right={<><Link className="btn" href="/soan/nhap-word"><Icon name="wordimp" size={18} />Nhập bài học từ Word</Link>{me?.isAdmin && <Link className="btn ghost" href="/soan/khoi">Quản lý khối lớp</Link>}</>} />
      <Msg text={msg.t} kind={msg.k} />
      {todo.length > 0 && <section className="card">
        <h2>Việc dở dang</h2>
        <ul style={{ margin: 0, paddingLeft: 20 }}>{todo.slice(0, 12).map((t, i) => <li key={i}><Link href={t.href}>{t.text}</Link></li>)}</ul>
      </section>}
      {!grades.length && <p className="empty">Chưa có khối lớp. <Link href="/soan/khoi">Tạo khối lớp đầu tiên</Link></p>}
      {grades.map(g => {
        const ls = lessons.filter(l => l.grade_id === g.id);
        return (
          <section key={g.id} style={{ ['--gc' as string]: g.color }}>
            <div className="row between" style={{ marginBottom: 10 }}>
              <div className="row"><span className="grade-badge" style={{ width: 32, height: 32, fontSize: 16, borderRadius: 9 }}>{g.short || g.name.slice(0, 2)}</span><h2 style={{ margin: 0 }}>{g.name}</h2></div>
              <button className="btn small" onClick={() => startAdd(g)}>Thêm bài</button>
            </div>
            {adding === g.id && <form className="card row" style={{ marginBottom: 12, alignItems: 'flex-end' }} onSubmit={e => { e.preventDefault(); create(g); }}>
              <label className="f" style={{ width: 110 }}>Unit<input className="in" type="number" min={1} max={20} value={unit} onChange={e => { const u = +e.target.value; setUnit(u); const n = unitNames(g.curriculum, g.short); if (n?.[u - 1]) setTitle(n[u - 1]); }} /></label>
              <label className="f" style={{ flex: 1, minWidth: 220 }}>Tên bài<input className="in" value={title} onChange={e => setTitle(e.target.value)} autoFocus /></label>
              <button className="btn" type="submit">Tạo bài</button><button className="btn ghost" type="button" onClick={() => setAdding(null)}>Hủy</button>
            </form>}
            {!ls.length ? <p className="muted">Chưa có bài nào trong khối này.</p> :
              <div className="scroll"><table className="t">
                <thead><tr><th>Unit</th><th>Tên bài</th><th>Người tạo</th><th className="n">Từ vựng</th><th className="n">Câu hỏi</th><th className="n">Trò chơi</th><th>Hiển thị</th><th /></tr></thead>
                <tbody>{ls.map(l => <tr key={l.id}>
                  <td>{l.unit}</td><td><Link href={`/soan/bai/${l.id}`}><b>{l.title}</b></Link></td><td><OwnerChip owner={l.owner_id} names={names} /></td>
                  <td className="n">{nv(l.id)}</td><td className="n">{nq(l.id)}</td><td className="n">{ng(l.id)}</td>
                  <td>{l.published ? <span className="chip">Hiện</span> : <span className="chip muted">Ẩn</span>}</td>
                  <td className="row" style={{ flexWrap: 'nowrap' }}><Link className="btn ghost small" href={`/soan/bai/${l.id}`}>{mine(l.owner_id) ? 'Soạn' : 'Xem'}</Link><Link className="btn ghost small" href={`/b/${l.id}`}>Xem</Link></td>
                </tr>)}</tbody>
              </table></div>}
          </section>);
      })}
    </main>
  );
}
