'use client';
import { PageHead } from '@/components/PageHead';
import { useMemo, useState } from 'react';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { fold } from '@/lib/util';
import type { Grade } from '@/lib/types';
import { clearClassCache, kindSlug, parseRows, type DmItem, type DmKind } from '@/lib/danhmuc';
import { useMe } from '@/components/Auth';
import { Loading, Msg } from '@/components/ui';
import { Icon } from '@/components/Icon';

type Draft = { name: string; code: string; grade_id: string; parent_id: string; size: string; note: string };
const blank: Draft = { name: '', code: '', grade_id: '', parent_id: '', size: '', note: '' };
const HELP: Record<string, string> = {
  lop: 'Danh sách lớp bạn dạy. Tên lớp hiện thành gợi ý ở ô “Lớp” khi chơi trò chơi, soạn giáo án, lọc kết quả và khi học sinh làm bài kiểm tra.',
  nam_hoc: 'Năm học dùng để nhóm các lớp (ví dụ 2026-2027).',
  chu_de: 'Chủ đề bài học (ví dụ Gia đình, Lễ hội, Ăn uống) để phân loại bài giảng.',
};

export default function DanhMuc() {
  const me = useMe();
  const { data, error, reload } = useLoad(async () => {
    const [kinds, items, grades] = await Promise.all([
      must(sb.from('danh_muc_loai').select('*').order('sort_order').order('label')),
      must(sb.from('danh_muc').select('*').order('sort_order').order('name')),
      must(sb.from('grades').select('*').order('sort_order')),
    ]);
    return { kinds: kinds as DmKind[], items: items as DmItem[], grades: grades as Grade[] };
  }, []);
  const [kind, setKind] = useState('lop');
  const [q, setQ] = useState('');
  const [fYear, setFYear] = useState('');
  const [fGrade, setFGrade] = useState('');
  const [hidden, setHidden] = useState(false);
  const [edit, setEdit] = useState<number | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(blank);
  const [bulk, setBulk] = useState<string | null>(null);
  const [newKind, setNewKind] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; k?: 'ok' | 'err' }>({ t: '' });
  const say = (t: string, k?: 'ok' | 'err') => setMsg({ t, k });

  const all = data?.items || [];
  const years = useMemo(() => all.filter(i => i.kind === 'nam_hoc'), [all]);

  if (error) return (
    <main className="wrap page stack">
      <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Danh mục' }]} title="Danh mục" icon="catalog" tone="#0e7fbd" />
      <Msg text={/danh_muc/.test(error) ? 'Chưa có bảng Danh mục trên Supabase — cần chạy file supabase/017_danh_muc.sql.' : error} kind="err" />
    </main>
  );
  if (!data) return <main className="wrap page"><Loading /></main>;
  const { kinds, grades } = data;
  const K = kinds.find(k => k.kind === kind) || kinds[0];
  if (!K) return <main className="wrap page"><Msg text="Chưa có loại danh mục nào." kind="err" /></main>;
  const isLop = K.kind === 'lop';
  const gradeName = (id: string | null) => grades.find(g => g.id === id)?.name || '';
  const yearName = (id: number | null) => years.find(y => y.id === id)?.name || '';
  const mine = all.filter(i => i.kind === K.kind);
  const rows = mine.filter(i => (hidden || i.active) && (!q || fold(i.name + ' ' + i.code + ' ' + i.note).includes(fold(q)))
    && (!isLop || ((!fYear || String(i.parent_id) === fYear) && (!fGrade || i.grade_id === fGrade))));
  const canDel = (i: DmItem) => !!me?.canEdit(i.owner_id) || (!i.owner_id && !!me?.isAdmin);

  const open = (i?: DmItem) => {
    setBulk(null); say('');
    if (!i) {
      const lastYear = years.filter(y => y.active).at(-1);
      setEdit('new'); setDraft({ ...blank, parent_id: isLop ? (fYear || (lastYear ? String(lastYear.id) : '')) : '', grade_id: isLop ? fGrade : '' });
    } else {
      setEdit(i.id); setDraft({ name: i.name, code: i.code, grade_id: i.grade_id || '', parent_id: i.parent_id ? String(i.parent_id) : '', size: i.size == null ? '' : String(i.size), note: i.note });
    }
  };
  const rowOf = (d: Draft) => {
    const size = d.size.trim() === '' ? null : Math.max(0, Math.min(200, Math.round(Number(d.size) || 0)));
    return {
      name: d.name.trim().slice(0, 80), code: d.code.trim().slice(0, 30), note: d.note.trim().slice(0, 300),
      ...(isLop ? { grade_id: d.grade_id || null, parent_id: d.parent_id ? Number(d.parent_id) : null, size } : {}),
    };
  };
  const dup = (name: string, id?: number) => mine.some(i => i.id !== id && fold(i.name) === fold(name));
  const save = async () => {
    const row = rowOf(draft);
    if (!row.name) return say('Hãy nhập tên.', 'err');
    if (dup(row.name, edit === 'new' ? undefined : edit!)) return say(`“${row.name}” đã có trong danh mục ${K.label}.`, 'err');
    setBusy(true);
    const { error: e } = edit === 'new'
      ? await sb.from('danh_muc').insert({ ...row, kind: K.kind, active: true, sort_order: (mine.at(-1)?.sort_order ?? 0) + 1 })
      : await sb.from('danh_muc').update({ ...row, updated_at: new Date().toISOString() }).eq('id', edit!);
    setBusy(false);
    if (e) return say('Không lưu được: ' + e.message, 'err');
    say(edit === 'new' ? `Đã thêm “${row.name}”.` : 'Đã lưu.', 'ok'); setEdit(null); clearClassCache(); reload();
  };
  const toggle = async (i: DmItem) => {
    const { error: e } = await sb.from('danh_muc').update({ active: !i.active, updated_at: new Date().toISOString() }).eq('id', i.id);
    if (e) say(e.message, 'err'); else { say(i.active ? `Đã ẩn “${i.name}” (không còn hiện trong gợi ý).` : `Đã hiện lại “${i.name}”.`, 'ok'); clearClassCache(); reload(); }
  };
  const del = async (i: DmItem) => {
    const kids = all.filter(x => x.parent_id === i.id).length;
    if (!confirm(`Xóa “${i.name}” khỏi danh mục ${K.label}?${kids ? `\n${kids} lớp đang thuộc năm học này sẽ không còn năm học.` : ''}\nKết quả, bài làm đã lưu không bị ảnh hưởng.`)) return;
    const { error: e } = await sb.from('danh_muc').delete().eq('id', i.id);
    if (e) say(e.message, 'err'); else { say(`Đã xóa “${i.name}”.`, 'ok'); clearClassCache(); reload(); }
  };
  const move = async (i: DmItem, d: -1 | 1) => {
    const list = mine; const at = list.findIndex(x => x.id === i.id), j = at + d;
    if (j < 0 || j >= list.length) return;
    const a = [...list]; [a[at], a[j]] = [a[j], a[at]];
    const res = await Promise.all(a.map((x, n) => (x.sort_order === n + 1 ? null : sb.from('danh_muc').update({ sort_order: n + 1 }).eq('id', x.id))).filter(Boolean));
    const bad = res.find(r => r && r.error);
    if (bad?.error) say(bad.error.message, 'err'); else { clearClassCache(); reload(); }
  };

  // thêm nhiều
  const parsed = bulk === null ? [] : parseRows(bulk).map(c => {
    if (!isLop) return { name: c[0], code: c[1] || '', note: c[2] || '' };
    const g = c[1] ? grades.find(x => fold(x.name) === fold(c[1]) || x.short === c[1].replace(/\D/g, '') || fold(x.short) === fold(c[1])) : undefined;
    const autoG = !c[1] ? grades.find(x => x.short && new RegExp('^' + x.short + '\\D').test(c[0])) : undefined;
    const y = c[2] ? years.find(x => fold(x.name) === fold(c[2])) : (fYear ? years.find(x => String(x.id) === fYear) : years.filter(x => x.active).at(-1));
    const n = Number(c[3]);
    return { name: c[0], code: '', note: c[4] || '', grade_id: (g || autoG)?.id || null, parent_id: y?.id || null, size: c[3] && isFinite(n) ? Math.max(0, Math.min(200, Math.round(n))) : null };
  }).filter(r => r.name);
  const fresh = parsed.filter((r, n) => !dup(r.name) && parsed.findIndex(x => fold(x.name) === fold(r.name)) === n);
  const addBulk = async () => {
    if (!fresh.length) return;
    setBusy(true);
    const base = mine.at(-1)?.sort_order ?? 0;
    const { error: e } = await sb.from('danh_muc').insert(fresh.map((r, n) => ({ ...r, name: r.name.slice(0, 80), kind: K.kind, active: true, sort_order: base + n + 1 })));
    setBusy(false);
    if (e) return say('Không thêm được: ' + e.message, 'err');
    say(`Đã thêm ${fresh.length} mục${parsed.length > fresh.length ? ` (bỏ ${parsed.length - fresh.length} mục trùng)` : ''}.`, 'ok'); setBulk(null); clearClassCache(); reload();
  };

  // loại danh mục
  const addKind = async () => {
    const label = (newKind || '').trim();
    const slug = kindSlug(label);
    if (!label || slug.length < 2) return say('Tên loại danh mục cần ít nhất 2 chữ cái.', 'err');
    if (kinds.some(k => k.kind === slug || fold(k.label) === fold(label))) return say(`Đã có loại “${label}”.`, 'err');
    const { error: e } = await sb.from('danh_muc_loai').insert({ kind: slug, label: label.slice(0, 40), icon: 'catalog', builtin: false, sort_order: (kinds.at(-1)?.sort_order ?? 0) + 1 });
    if (e) return say('Không thêm được: ' + e.message, 'err');
    setNewKind(null); setKind(slug); say(`Đã tạo danh mục “${label}”.`, 'ok'); reload();
  };
  const renameKind = async () => {
    const label = prompt('Tên mới của danh mục:', K.label)?.trim();
    if (!label || label === K.label) return;
    const { error: e } = await sb.from('danh_muc_loai').update({ label: label.slice(0, 40) }).eq('kind', K.kind);
    if (e) say(e.message, 'err'); else reload();
  };
  const delKind = async () => {
    if (!confirm(`Xóa cả danh mục “${K.label}” và ${mine.length} mục bên trong?`)) return;
    const { error: e } = await sb.from('danh_muc_loai').delete().eq('kind', K.kind);
    if (e) say(e.message, 'err'); else { setKind('lop'); say(`Đã xóa danh mục “${K.label}”.`, 'ok'); reload(); }
  };

  const editor = (
    <tr className="dm-edit">
      <td colSpan={isLop ? 8 : 6}>
        <div className="dm-form" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); save(); } if (e.key === 'Escape') setEdit(null); }}>
          <label className="f">{isLop ? 'Tên lớp' : 'Tên'}<input className="in" autoFocus value={draft.name} maxLength={80} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder={isLop ? '8A1' : K.kind === 'nam_hoc' ? '2026-2027' : 'Tên mục'} /></label>
          {isLop && <>
            <label className="f">Khối<select className="in" value={draft.grade_id} onChange={e => setDraft({ ...draft, grade_id: e.target.value })}><option value="">—</option>{grades.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
            <label className="f">Năm học<select className="in" value={draft.parent_id} onChange={e => setDraft({ ...draft, parent_id: e.target.value })}><option value="">—</option>{years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}</select></label>
            <label className="f">Sĩ số<input className="in" type="number" min={0} max={200} value={draft.size} onChange={e => setDraft({ ...draft, size: e.target.value })} /></label>
          </>}
          {!isLop && <label className="f">Mã (không bắt buộc)<input className="in" value={draft.code} maxLength={30} onChange={e => setDraft({ ...draft, code: e.target.value })} /></label>}
          <label className="f dm-note">Ghi chú<input className="in" value={draft.note} maxLength={300} onChange={e => setDraft({ ...draft, note: e.target.value })} placeholder={isLop ? 'Ví dụ: buổi chiều, phòng 204' : ''} /></label>
          <div className="row dm-form-acts">
            <button className="btn small" onClick={save} disabled={busy}><Icon name="check" size={15} />{edit === 'new' ? 'Thêm' : 'Lưu'}</button>
            <button className="btn ghost small" onClick={() => setEdit(null)}>Hủy</button>
          </div>
        </div>
      </td>
    </tr>
  );

  return (
    <main className="wrap page stack">
      <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Danh mục' }]} title="Danh mục" icon="catalog" tone="#0e7fbd"
        sub="Lớp học, năm học, chủ đề… dùng chung cho cả trang web." />
      <Msg text={msg.t} kind={msg.k} />

      <div className="dm-layout">
        <aside className="kt-outline dm-kinds" aria-label="Loại danh mục">
          {kinds.map(k => {
            const n = all.filter(i => i.kind === k.kind).length;
            return (
              <button key={k.kind} className={k.kind === K.kind ? 'on' : ''} aria-current={k.kind === K.kind ? 'true' : undefined}
                onClick={() => { setKind(k.kind); setEdit(null); setBulk(null); setQ(''); setFYear(''); setFGrade(''); say(''); }}>
                <Icon name={k.icon || 'board'} size={17} /><span>{k.label}<small>{n} mục</small></span>
              </button>
            );
          })}
          {newKind === null
            ? <button className="btn ghost small dm-addkind" onClick={() => setNewKind('')}><Icon name="plus" size={14} />Thêm loại danh mục</button>
            : <div className="dm-newkind">
                <input className="in" autoFocus value={newKind} maxLength={40} placeholder="Ví dụ: Phòng học" aria-label="Tên loại danh mục mới"
                  onChange={e => setNewKind(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addKind(); if (e.key === 'Escape') setNewKind(null); }} />
                <div className="row"><button className="btn small" onClick={addKind}>Tạo</button><button className="btn ghost small" onClick={() => setNewKind(null)}>Hủy</button></div>
              </div>}
        </aside>

        <section className="kt-panel stack">
          <div className="kt-panel-head">
            <div>
              <h2 style={{ margin: 0 }}>{K.label} <span className="muted">({mine.length})</span></h2>
              {HELP[K.kind] && <p className="muted" style={{ margin: '4px 0 0' }}>{HELP[K.kind]}</p>}
            </div>
            <div className="row">
              {!K.builtin && <button className="btn ghost small" onClick={renameKind}><Icon name="edit" size={14} />Đổi tên</button>}
              {!K.builtin && me?.isAdmin && <button className="btn danger small" onClick={delKind}><Icon name="trash" size={14} />Xóa danh mục</button>}
            </div>
          </div>

          <div className="dm-tools">
            <label className="f">Tìm<input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder={isLop ? 'Tên lớp, ghi chú…' : 'Tìm…'} /></label>
            {isLop && <label className="f">Năm học<select className="in" value={fYear} onChange={e => setFYear(e.target.value)}><option value="">Tất cả</option>{years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}</select></label>}
            {isLop && <label className="f">Khối<select className="in" value={fGrade} onChange={e => setFGrade(e.target.value)}><option value="">Tất cả</option>{grades.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
            <label className="kt-switch small"><input type="checkbox" checked={hidden} onChange={e => setHidden(e.target.checked)} /><span>Hiện cả mục đã ẩn</span></label>
            <div className="row dm-tools-acts">
              <button className="btn" onClick={() => open()} disabled={edit === 'new'}><Icon name="plus" size={16} />Thêm {isLop ? 'lớp' : 'mục'}</button>
              <button className={'btn ghost' + (bulk !== null ? ' on' : '')} onClick={() => { setBulk(bulk === null ? '' : null); setEdit(null); }} aria-expanded={bulk !== null}><Icon name="wordimp" size={16} />Thêm nhiều</button>
            </div>
          </div>

          {bulk !== null && (
            <div className="kt-tool card stack">
              <p className="muted" style={{ margin: 0 }}>
                {isLop
                  ? 'Mỗi dòng một lớp. Có thể dán thẳng từ Excel (các cột: Tên lớp | Khối | Năm học | Sĩ số | Ghi chú — chỉ cần cột Tên lớp; khối tự đoán theo tên, ví dụ 8A1 → Lớp 8).'
                  : 'Mỗi dòng một mục. Có thể dán từ Excel (các cột: Tên | Mã | Ghi chú).'}
              </p>
              <textarea className="in" rows={6} value={bulk} onChange={e => setBulk(e.target.value)} placeholder={isLop ? '8A1\n8A2\t8\t2026-2027\t38\n7B | Lớp 7' : K.kind === 'nam_hoc' ? '2025-2026\n2026-2027' : 'Gia đình\nLễ hội\nĂn uống'} aria-label="Dán danh sách" />
              {parsed.length > 0 && (
                <p style={{ margin: 0 }}><b>Đọc được {parsed.length} mục</b>{parsed.length > fresh.length && <span className="muted"> · {parsed.length - fresh.length} mục trùng sẽ bỏ qua</span>}
                  {isLop && <span className="muted"> · {fresh.slice(0, 6).map(r => `${r.name}${'grade_id' in r && r.grade_id ? ' (' + gradeName(r.grade_id) + ')' : ''}`).join(', ')}{fresh.length > 6 ? '…' : ''}</span>}</p>
              )}
              <div className="row">
                <button className="btn small" onClick={addBulk} disabled={!fresh.length || busy}><Icon name="plus" size={14} />Thêm {fresh.length || ''} mục</button>
                <button className="btn ghost small" onClick={() => setBulk(null)}>Đóng</button>
              </div>
            </div>
          )}

          <div className="dm-tablewrap">
            <table className="t dm-table">
              <thead><tr>
                <th>#</th><th>{isLop ? 'Lớp' : 'Tên'}</th>
                {isLop ? <><th>Khối</th><th>Năm học</th><th>Sĩ số</th></> : <th>Mã</th>}
                <th>Ghi chú</th><th>Trạng thái</th><th aria-label="Thao tác" />
              </tr></thead>
              <tbody>
                {edit === 'new' && editor}
                {rows.map((i, n) => edit === i.id ? <EditorRow key={i.id}>{editor}</EditorRow> : (
                  <tr key={i.id} className={i.active ? '' : 'dm-off'}>
                    <td className="n">{n + 1}</td>
                    <td><b>{i.name}</b></td>
                    {isLop ? <><td>{gradeName(i.grade_id) || <span className="muted">—</span>}</td><td>{yearName(i.parent_id) || <span className="muted">—</span>}</td><td className="n">{i.size ?? <span className="muted">—</span>}</td></>
                      : <td>{i.code || <span className="muted">—</span>}</td>}
                    <td className="dm-notecell">{i.note || <span className="muted">—</span>}</td>
                    <td>{i.active ? <span className="chip ok">Đang dùng</span> : <span className="chip warn">Đã ẩn</span>}</td>
                    <td>
                      <div className="row dm-acts">
                        <button className="icon-btn" onClick={() => move(i, -1)} disabled={!!q || mine[0]?.id === i.id} aria-label={`Đưa ${i.name} lên`}><Icon name="up" size={15} /></button>
                        <button className="icon-btn" onClick={() => move(i, 1)} disabled={!!q || mine.at(-1)?.id === i.id} aria-label={`Đưa ${i.name} xuống`}><Icon name="down" size={15} /></button>
                        <button className="icon-btn" onClick={() => open(i)} aria-label={`Sửa ${i.name}`} title="Sửa"><Icon name="edit" size={15} /></button>
                        <button className="icon-btn" onClick={() => toggle(i)} aria-label={i.active ? `Ẩn ${i.name}` : `Hiện ${i.name}`} title={i.active ? 'Ẩn' : 'Hiện lại'}><Icon name={i.active ? 'eyeoff' : 'eye'} size={15} /></button>
                        {canDel(i) && <button className="icon-btn" onClick={() => del(i)} aria-label={`Xóa ${i.name}`} title="Xóa"><Icon name="trash" size={15} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {!rows.length && edit !== 'new' && <tr><td colSpan={isLop ? 8 : 6} className="muted">{mine.length ? 'Không có mục nào khớp bộ lọc.' : `Chưa có mục nào. Bấm “Thêm ${isLop ? 'lớp' : 'mục'}” hoặc “Thêm nhiều”.`}</td></tr>}
              </tbody>
            </table>
          </div>
          {isLop && <p className="muted small" style={{ margin: 0 }}>Ẩn lớp (ví dụ lớp năm cũ) thì lớp đó không còn hiện trong gợi ý, nhưng kết quả và bài làm cũ vẫn giữ nguyên.</p>}
        </section>
      </div>
    </main>
  );
}

const EditorRow = ({ children }: { children: React.ReactNode }) => <>{children}</>;
