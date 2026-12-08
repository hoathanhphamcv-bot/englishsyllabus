'use client';
import { Icon } from '@/components/Icon';
import { PageHead } from '@/components/PageHead';
import { useState } from 'react';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import type { Grade } from '@/lib/types';
import { useMe } from '@/components/Auth';
import { Loading, Msg } from '@/components/ui';

const PALETTE = ['#d4202a', '#d9590b', '#0b7a62', '#2457c5', '#8a2bb5', '#b8860b', '#0e7490', '#be185d'];
type Draft = Pick<Grade, 'name' | 'short' | 'curriculum' | 'color'>;
const blank: Draft = { name: '', short: '', curriculum: '', color: PALETTE[0] };

export default function GradesAdmin() {
  const me = useMe();
  const { data, error, reload } = useLoad(async () => {
    const [grades, lessons] = await Promise.all([
      must(sb.from('grades').select('*').order('sort_order').order('name')),
      must(sb.from('lessons').select('grade_id')),
    ]);
    return { grades: grades as Grade[], lessons: lessons as { grade_id: string | null }[] };
  }, []);
  const [edit, setEdit] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(blank);
  const [msg, setMsg] = useState<{ t: string; k?: 'ok' | 'err' }>({ t: '' });
  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  if (!me?.isAdmin) return <main className="wrap page stack"><PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Khối lớp' }]} title="Khối lớp" icon="gradcap" tone="#6d4fd1" /><p className="readonly-note">Chỉ admin được thêm, sửa hoặc sắp xếp khối lớp.</p><ul>{data.grades.map(g => <li key={g.id}>{g.name} · {g.curriculum}</li>)}</ul></main>;
  const { grades, lessons } = data;
  const count = (id: string) => lessons.filter(l => l.grade_id === id).length;
  const say = (t: string, k?: 'ok' | 'err') => setMsg({ t, k });

  const open = (g?: Grade) => { setEdit(g ? g.id : 'new'); setDraft(g ? { name: g.name, short: g.short, curriculum: g.curriculum, color: g.color } : { ...blank, color: PALETTE[grades.length % PALETTE.length] }); say(''); };
  const save = async () => {
    if (!draft.name.trim()) { say('Hãy nhập tên khối.', 'err'); return; }
    const row = { name: draft.name.trim(), short: draft.short.trim().slice(0, 4), curriculum: draft.curriculum.trim(), color: draft.color };
    const { error: e } = edit === 'new'
      ? await sb.from('grades').insert({ ...row, sort_order: (grades.at(-1)?.sort_order ?? 0) + 1 })
      : await sb.from('grades').update(row).eq('id', edit!);
    if (e) say('Không lưu được: ' + e.message, 'err'); else { say('Đã lưu khối lớp.', 'ok'); setEdit(null); reload(); }
  };
  const move = async (i: number, d: number) => {
    const j = i + d; if (j < 0 || j >= grades.length) return;
    const a = grades[i], b = grades[j];
    // Đánh lại thứ tự cho cả danh sách rồi đổi chỗ hai khối
    const order = grades.map(g => g.id); [order[i], order[j]] = [order[j], order[i]];
    await Promise.all(order.map((id, k) => sb.from('grades').update({ sort_order: k + 1 }).eq('id', id)));
    say(`Đã đổi chỗ ${a.name} và ${b.name}.`, 'ok'); reload();
  };
  const remove = async (g: Grade) => {
    const n = count(g.id);
    if (!confirm(n ? `Xóa khối “${g.name}” sẽ xóa luôn ${n} bài cùng toàn bộ nội dung và trò chơi của các bài đó. Không thể hoàn tác. Tiếp tục?` : `Xóa khối “${g.name}”?`)) return;
    const { error: e } = await sb.from('grades').delete().eq('id', g.id);
    if (e) say('Không xóa được: ' + e.message, 'err'); else { say('Đã xóa khối.', 'ok'); reload(); }
  };

  const form = (
    <form className="card stack" onSubmit={e => { e.preventDefault(); save(); }}>
      <h3>{edit === 'new' ? 'Thêm khối lớp' : 'Sửa khối lớp'}</h3>
      <div className="g4">
        <label className="f" style={{ gridColumn: 'span 2' }}>Tên khối<input className="in" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="Ví dụ: Starter, Lớp 3, A1" autoFocus /></label>
        <label className="f">Ký hiệu (tối đa 4)<input className="in" maxLength={4} value={draft.short} onChange={e => setDraft({ ...draft, short: e.target.value })} placeholder="ST" /></label>
        <label className="f">Màu<span className="row"><input type="color" value={draft.color} onChange={e => setDraft({ ...draft, color: e.target.value })} />
          {PALETTE.map(c => <button key={c} type="button" aria-label={`Chọn màu ${c}`} onClick={() => setDraft({ ...draft, color: c })} style={{ width: 24, height: 24, borderRadius: 6, border: draft.color === c ? '3px solid var(--ink)' : '1px solid var(--line)', background: c, cursor: 'pointer' }} />)}</span></label>
        <label className="f full">Giáo trình (không bắt buộc)<input className="in" value={draft.curriculum} onChange={e => setDraft({ ...draft, curriculum: e.target.value })} placeholder="Ví dụ: Global Success, Family and Friends" /></label>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Ghi “Global Success” và ký hiệu 6, 7, 8 hoặc 9 thì trang khối sẽ hiện đủ 12 Unit của sách.</p>
      <div className="row"><button className="btn" type="submit">Lưu</button><button className="btn ghost" type="button" onClick={() => setEdit(null)}>Hủy</button></div>
    </form>
  );

  return (
    <main className="wrap page stack">
      <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Khối lớp' }]} title="Khối lớp" icon="gradcap" tone="#6d4fd1" sub="Các khối lớp hiện ở trang chủ; kéo thứ tự, đổi màu, tên chương trình."
        right={edit === null ? <button className="btn" onClick={() => open()}><Icon name="plus" size={16} />Thêm khối lớp</button> : undefined} />
      <Msg text={msg.t} kind={msg.k} />
      {edit === 'new' && form}
      {!grades.length && edit !== 'new' && <p className="empty">Chưa có khối lớp nào.</p>}
      <div className="stack">
        {grades.map((g, i) => edit === g.id ? <div key={g.id}>{form}</div> : (
          <div key={g.id} className="card row between" style={{ ['--gc' as string]: g.color }}>
            <div className="row"><span className="grade-badge" style={{ width: 48, height: 48, fontSize: 22, borderRadius: 12 }}>{g.short || g.name.slice(0, 2)}</span>
              <div><b>{g.name}</b><div className="small muted">{g.curriculum || 'Không ghi giáo trình'} · {count(g.id)} bài</div></div></div>
            <div className="row">
              <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Đưa ${g.name} lên`}>↑</button>
              <button className="icon-btn" onClick={() => move(i, 1)} disabled={i === grades.length - 1} aria-label={`Đưa ${g.name} xuống`}>↓</button>
              <button className="btn ghost small" onClick={() => open(g)}>Sửa</button>
              <button className="btn danger small" onClick={() => remove(g)}>Xóa</button>
            </div>
          </div>))}
      </div>
    </main>
  );
}
