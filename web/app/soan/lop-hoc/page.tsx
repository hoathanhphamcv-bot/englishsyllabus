'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { PageHead, PhTab } from '@/components/PageHead';
import { sb, must } from '@/lib/supabase';
import { useMe } from '@/components/Auth';
import { Loading, Msg } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { LOAIS, LOAI_LABEL, loaiOrder, type DayLop } from '@/lib/caday';
import { makeXlsx, readText, readXlsx, type Grid } from '@/lib/tkb-import';
import {
  BANDS, LH_MISSING, avg, bandOf, f1, fmtScore, isMissing, isoDay, nameKey, parseRoster, parseScore, parseScores, rangeOf, shortDay, to10,
  type BaiDiem, type Diem, type HocSinh, type RepData, type RepRow,
} from '@/lib/lophoc';
import { LhCharts } from './charts';

type Tab = 'hs' | 'diem' | 'bao-cao';
type Say = (text: string, kind?: 'ok' | 'err') => void;
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'hs', label: 'Học sinh', icon: 'users' },
  { key: 'diem', label: 'Nhập điểm', icon: 'edit' },
  { key: 'bao-cao', label: 'Báo cáo', icon: 'chart' },
];
const today = () => isoDay(new Date());
const dayLabel = (s: string) => { const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); return `${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()]} ${shortDay(s)}/${s.slice(0, 4)}`; };

/** Đọc file Excel/CSV hoặc nội dung dán thành bảng */
async function gridOf(f: File): Promise<Grid> {
  if (/\.xlsx$/i.test(f.name)) { const sh = readXlsx(await f.arrayBuffer()); return sh.find(s => s.grid.some(r => r?.some(c => String(c || '').trim())))?.grid || []; }
  if (/\.(csv|txt|tsv)$/i.test(f.name)) return readText(await f.text());
  throw new Error('Chỉ nhận file .xlsx hoặc .csv. File .xls cũ: mở bằng Excel rồi “Lưu thành” .xlsx.');
}
const slug = (s: string) => nameKey(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lop';
/** Tải file .xlsx về máy */
function saveXlsx(sheets: Parameters<typeof makeXlsx>[0], filename: string) {
  const blob = new Blob([makeXlsx(sheets) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** File mẫu danh sách lớp: cột STT, Họ và tên, Mã HS (để trống tên → tự bỏ qua) */
function rosterTemplate(lopName: string) {
  saveXlsx([
    { name: 'Danh sách', rows: [['STT', 'Họ và tên', 'Mã HS'], ...Array.from({ length: 45 }, (_, i) => [String(i + 1), '', ''])], widths: [7, 34, 14] },
    { name: 'Hướng dẫn', widths: [100], rows: [['Hướng dẫn nhập danh sách lớp ' + lopName],
      ['Trang “Danh sách”: gõ họ và tên mỗi em vào cột “Họ và tên”, mỗi dòng một em (ví dụ: Nguyễn Văn An).'],
      ['Cột “Mã HS” không bắt buộc. Cột STT và các dòng để trống tên sẽ tự bỏ qua — không cần xóa.'],
      ['Có thể tách 2 cột “Họ đệm” + “Tên” thay cho cột “Họ và tên”; thêm cột ngày sinh, địa chỉ… cũng không sao.'],
      ['Lưu file rồi vào Lớp học → tab Học sinh → Nhập danh sách → chọn file. Em đã có trong lớp sẽ tự bỏ qua.']] },
  ], `mau-danh-sach-lop-${slug(lopName)}.xlsx`);
}

/** Lấy theo lô (tránh URL quá dài khi lọc nhiều id) */
async function inChunks<T>(ids: number[], q: (part: number[]) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 150) out.push(...(await must(q(ids.slice(i, i + 150)))) as T[]);
  return out;
}

export default function LopHocPage() {
  const me = useMe();
  const uid = me?.profile.id || '';
  const [lops, setLops] = useState<DayLop[] | null>(null);
  const [lopId, setLopId] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('hs');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState<{ text: string; kind?: 'ok' | 'err' }>({ text: '' });
  const say: Say = (text, kind = 'ok') => setMsg({ text, kind });

  useEffect(() => {
    if (!uid) return;
    must(sb.from('day_lop').select('*').eq('owner_id', uid).eq('active', true).order('sort_order').order('name'))
      .then(d => {
        const ls = (d as DayLop[]).sort((a, b) => loaiOrder(a.loai) - loaiOrder(b.loai) || a.sort_order - b.sort_order);
        setLops(ls);
        const qs = new URLSearchParams(location.search);
        const saved = (() => { try { return JSON.parse(localStorage.getItem('lop-hoc') || '{}'); } catch { return {}; } })();
        const want = Number(qs.get('lop') || saved.lop);
        setLopId(ls.find(l => l.id === want)?.id ?? ls[0]?.id ?? null);
        const t = (qs.get('tab') || saved.tab) as Tab; if (TABS.some(x => x.key === t)) setTab(t);
      })
      .catch(e => setErr(String(e.message || e)));
  }, [uid]);
  useEffect(() => { if (lopId) try { localStorage.setItem('lop-hoc', JSON.stringify({ lop: lopId, tab })); } catch { /* bỏ qua */ } }, [lopId, tab]);
  useEffect(() => { if (!msg.text) return; const h = setTimeout(() => setMsg({ text: '' }), msg.kind === 'err' ? 7000 : 2500); return () => clearTimeout(h); }, [msg]);

  const crumbs = [{ label: 'Soạn bài', href: '/soan' }, { label: 'Lớp học' }];
  if (!me) return <main className="wrap page"><Loading /></main>;
  if (err) return <main className="wrap page stack"><PageHead crumbs={crumbs} title="Lớp học" icon="users" /><Msg text={err} kind="err" /></main>;
  if (!lops) return <main className="wrap page"><Loading /></main>;
  const lop = lops.find(l => l.id === lopId) || null;

  return (
    <main className="wrap page stack lh-page">
      <PageHead crumbs={crumbs} title="Lớp học" icon="users" tone="#2f9e44"
        sub="Danh sách học sinh từng lớp, điểm các bài kiểm tra hằng ngày và báo cáo theo khoảng thời gian."
        right={lops.length > 0 && tab !== 'bao-cao' ? <LopSelect lops={lops} value={lopId} onChange={setLopId} /> : undefined}
        tabs={TABS.map(t => <PhTab key={t.key} on={tab === t.key} icon={t.icon} onClick={() => setTab(t.key)}>{t.label}</PhTab>)} />
      <Msg text={msg.text} kind={msg.kind} />
      {!lops.length ? (
        <p className="card muted">Chưa có lớp nào. Lớp lấy theo danh sách lớp ở <Link href="/soan/ca-day">Ca dạy</Link> — thêm lớp ở đó trước rồi quay lại đây.</p>
      ) : tab === 'bao-cao' ? <Report lops={lops} first={lopId} uid={uid} />
        : !lop ? null
          : tab === 'hs' ? <Roster key={lop.id} lop={lop} uid={uid} say={say} />
            : <Scores key={lop.id} lop={lop} uid={uid} say={say} />}
    </main>
  );
}

function LopSelect({ lops, value, onChange, all }: { lops: DayLop[]; value: number | null; onChange: (id: number | null) => void; all?: boolean }) {
  return (
    <label className="lh-lop"><Icon name="users" size={16} />
      <select className="in" value={value ?? ''} onChange={e => onChange(e.target.value ? Number(e.target.value) : null)} aria-label="Chọn lớp">
        {all && <option value="">Tất cả lớp</option>}
        {LOAIS.map(l => { const ls = lops.filter(x => x.loai === l); return ls.length ? <optgroup key={l} label={LOAI_LABEL[l]}>{ls.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup> : null; })}
      </select>
    </label>
  );
}

/* ================= Học sinh ================= */
function Roster({ lop, uid, say }: { lop: DayLop; uid: string; say: Say }) {
  const [list, setList] = useState<HocSinh[] | null>(null);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [imp, setImp] = useState(false);
  const [showOff, setShowOff] = useState(false);
  const [edit, setEdit] = useState<{ id: number; name: string; ma: string; note: string } | null>(null);
  const load = async () => {
    try { setList(await must(sb.from('hoc_sinh').select('*').eq('lop_id', lop.id).order('sort_order').order('id')) as HocSinh[]); }
    catch (e) { setErr(String((e as Error).message)); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <Msg text={isMissing(err) ? LH_MISSING : err} kind="err" />;
  if (!list) return <Loading />;
  const act = list.filter(h => h.active), off = list.filter(h => !h.active);
  const has = (n: string) => list.some(h => nameKey(h.name) === nameKey(n));
  const nextOrder = () => (list.at(-1)?.sort_order ?? 0) + 1;

  const add = async () => {
    const n = name.trim().replace(/\s+/g, ' ');
    if (!n) return;
    if (has(n) && !confirm(`Lớp đã có em “${n}”. Vẫn thêm (trùng tên)?`)) return;
    const { error } = await sb.from('hoc_sinh').insert({ owner_id: uid, lop_id: lop.id, name: n.slice(0, 80), sort_order: nextOrder() });
    if (error) return say('Không thêm được: ' + error.message, 'err');
    setName(''); say(`Đã thêm ${n}`); load();
  };
  const addMany = async (rows: { name: string; ma: string }[]) => {
    const base = nextOrder();
    const { error } = await sb.from('hoc_sinh').insert(rows.map((r, i) => ({ owner_id: uid, lop_id: lop.id, name: r.name, ma: r.ma, sort_order: base + i })));
    if (error) return say('Không nhập được: ' + error.message, 'err');
    say(`Đã thêm ${rows.length} học sinh vào lớp ${lop.name}`); setImp(false); load();
  };
  const save = async () => {
    if (!edit) return;
    const n = edit.name.trim().replace(/\s+/g, ' ');
    if (!n) return say('Tên không được để trống.', 'err');
    const { error } = await sb.from('hoc_sinh').update({ name: n.slice(0, 80), ma: edit.ma.trim().slice(0, 30), note: edit.note.trim().slice(0, 200) }).eq('id', edit.id);
    if (error) return say(error.message, 'err');
    setEdit(null); say('Đã lưu'); load();
  };
  const toggle = async (h: HocSinh) => {
    const { error } = await sb.from('hoc_sinh').update({ active: !h.active }).eq('id', h.id);
    if (error) return say(error.message, 'err');
    say(h.active ? `Đã chuyển ${h.name} sang “đã nghỉ” (giữ điểm cũ)` : `Đã đưa ${h.name} trở lại lớp`); load();
  };
  const del = async (h: HocSinh) => {
    if (!confirm(`Xóa hẳn ${h.name} và toàn bộ điểm của em? Không khôi phục được.\n\nNếu em chỉ nghỉ học / chuyển lớp, bấm nút “Đã nghỉ” để ẩn mà vẫn giữ điểm.`)) return;
    const { error } = await sb.from('hoc_sinh').delete().eq('id', h.id);
    if (error) return say(error.message, 'err');
    say(`Đã xóa ${h.name}`); load();
  };
  const move = async (h: HocSinh, d: -1 | 1) => {
    const i = act.findIndex(x => x.id === h.id), j = i + d; if (j < 0 || j >= act.length) return;
    const a = [...act]; [a[i], a[j]] = [a[j], a[i]];
    await Promise.all(a.map((x, n) => (x.sort_order === n + 1 ? null : sb.from('hoc_sinh').update({ sort_order: n + 1 }).eq('id', x.id))).filter(Boolean));
    load();
  };
  // xếp theo tên (chữ cuối), rồi họ — như sổ điểm
  const sortByName = async () => {
    if (!confirm('Xếp lại danh sách theo tên (A → Z, theo tên riêng rồi đến họ)?')) return;
    const last = (s: string) => s.trim().split(/\s+/).at(-1) || '';
    const a = [...act].sort((x, y) => last(x.name).localeCompare(last(y.name), 'vi') || x.name.localeCompare(y.name, 'vi'));
    await Promise.all(a.map((x, n) => sb.from('hoc_sinh').update({ sort_order: n + 1 }).eq('id', x.id)));
    say('Đã xếp theo tên'); load();
  };

  const rows = showOff ? [...act, ...off] : act;
  return (
    <div className="stack">
      <section className="card lh-block">
        <div className="lh-bh">
          <i className="lh-ico"><Icon name="users" size={20} /></i>
          <div><h3>Lớp {lop.name} <span className="muted">· {act.length} học sinh</span></h3><small>{LOAI_LABEL[lop.loai]}{off.length ? ` · ${off.length} em đã nghỉ` : ''}</small></div>
          <button className={'btn small' + (imp ? ' on' : '')} onClick={() => setImp(v => !v)} aria-expanded={imp}><Icon name="upload" size={15} />Nhập danh sách (Excel / dán)</button>
        </div>
        <form className="row lh-add" onSubmit={e => { e.preventDefault(); add(); }}>
          <input className="in" value={name} onChange={e => setName(e.target.value)} maxLength={80} placeholder="Gõ họ tên học sinh rồi Enter" aria-label="Họ tên học sinh mới" />
          <button className="btn small" disabled={!name.trim()}><Icon name="plus" size={15} />Thêm em</button>
        </form>
        {imp && <RosterImport lopName={lop.name} existing={list} onAdd={addMany} onClose={() => setImp(false)} />}
      </section>

      <section className="card" style={{ padding: 0, overflow: 'auto' }}>
        {!rows.length ? <p className="muted" style={{ padding: 16, margin: 0 }}>Lớp chưa có học sinh. Gõ tên ở trên, hoặc bấm <b>Nhập danh sách</b> để dán / chọn file Excel.</p> : (
          <table className="t lh-roster">
            <thead><tr><th className="n">STT</th><th>Họ và tên</th><th>Mã HS</th><th>Ghi chú</th><th aria-label="Thao tác" /></tr></thead>
            <tbody>
              {rows.map((h, i) => edit?.id === h.id ? (
                <tr key={h.id} className="lh-editrow">
                  <td className="n">{i + 1}</td>
                  <td><input className="in" autoFocus value={edit.name} maxLength={80} onChange={e => setEdit({ ...edit, name: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEdit(null); }} aria-label="Họ tên" /></td>
                  <td><input className="in" value={edit.ma} maxLength={30} onChange={e => setEdit({ ...edit, ma: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') save(); }} aria-label="Mã học sinh" /></td>
                  <td><input className="in" value={edit.note} maxLength={200} onChange={e => setEdit({ ...edit, note: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') save(); }} aria-label="Ghi chú" /></td>
                  <td><div className="row lh-acts"><button className="btn small" onClick={save}><Icon name="check" size={14} />Lưu</button><button className="btn ghost small" onClick={() => setEdit(null)}>Hủy</button></div></td>
                </tr>
              ) : (
                <tr key={h.id} className={h.active ? '' : 'lh-off'}>
                  <td className="n">{i + 1}</td>
                  <td><b>{h.name}</b>{!h.active && <span className="chip warn" style={{ marginLeft: 6 }}>Đã nghỉ</span>}</td>
                  <td>{h.ma || <span className="muted">—</span>}</td>
                  <td className="lh-note">{h.note || <span className="muted">—</span>}</td>
                  <td><div className="row lh-acts">
                    {h.active && <>
                      <button className="icon-btn" onClick={() => move(h, -1)} disabled={act[0]?.id === h.id} aria-label={`Đưa ${h.name} lên`}><Icon name="up" size={15} /></button>
                      <button className="icon-btn" onClick={() => move(h, 1)} disabled={act.at(-1)?.id === h.id} aria-label={`Đưa ${h.name} xuống`}><Icon name="down" size={15} /></button>
                    </>}
                    <button className="icon-btn" onClick={() => setEdit({ id: h.id, name: h.name, ma: h.ma, note: h.note })} aria-label={`Sửa ${h.name}`}><Icon name="edit" size={15} /></button>
                    <button className="icon-btn" onClick={() => toggle(h)} title={h.active ? 'Đã nghỉ / chuyển lớp (ẩn, giữ điểm)' : 'Đưa trở lại lớp'} aria-label={h.active ? `${h.name} đã nghỉ` : `Đưa ${h.name} trở lại`}><Icon name={h.active ? 'eyeoff' : 'eye'} size={15} /></button>
                    <button className="icon-btn" onClick={() => del(h)} aria-label={`Xóa ${h.name}`}><Icon name="trash" size={15} /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <div className="row">
        {act.length > 1 && <button className="btn ghost small" onClick={sortByName}><Icon name="reset" size={14} />Xếp theo tên A → Z</button>}
        {off.length > 0 && <label className="kt-switch small"><input type="checkbox" checked={showOff} onChange={e => setShowOff(e.target.checked)} /><span>Hiện cả {off.length} em đã nghỉ</span></label>}
      </div>
    </div>
  );
}

function RosterImport({ lopName, existing, onAdd, onClose }: { lopName: string; existing: HocSinh[]; onAdd: (rows: { name: string; ma: string }[]) => void; onClose: () => void }) {
  const [paste, setPaste] = useState('');
  const [file, setFile] = useState<{ name: string; rows: { name: string; ma: string }[] } | null>(null);
  const [err, setErr] = useState('');
  const fromPaste = useMemo(() => (paste.trim() ? parseRoster(readText(paste)) : []), [paste]);
  const rows = file?.rows || fromPaste;
  const seen = new Set(existing.map(h => nameKey(h.name)));
  const fresh: typeof rows = [], dup: string[] = [];
  rows.forEach(r => { const k = nameKey(r.name); if (seen.has(k)) dup.push(r.name); else { seen.add(k); fresh.push(r); } });
  const onFile = async (f?: File) => {
    if (!f) return; setErr('');
    try { const r = parseRoster(await gridOf(f)); if (!r.length) throw new Error('Không thấy cột họ tên trong file.'); setFile({ name: f.name, rows: r }); setPaste(''); }
    catch (e) { setFile(null); setErr(String((e as Error).message)); }
  };
  return (
    <div className="lh-tool">
      <div className="lh-tool-src">
        <label className="kt-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
          <Icon name="upload" size={22} />
          <span><b>{file ? 'Chọn file khác' : 'Chọn file Excel (.xlsx, .csv)'}</b> hoặc kéo thả vào đây</span>
          <small>{file ? file.name : 'Có cột “Họ và tên” (hoặc 2 cột “Họ đệm” + “Tên”); cột STT tự bỏ qua'}</small>
          <input type="file" accept=".xlsx,.csv,.txt,.tsv" onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} aria-label="Chọn file danh sách lớp" />
        </label>
        <textarea className="in" rows={5} value={paste} onChange={e => { setPaste(e.target.value); setFile(null); }} placeholder={'Hoặc dán danh sách: mỗi dòng một em\nNguyễn Văn An\nTrần Thị Bình\n(dán cả bảng từ Excel cũng được)'} aria-label="Dán danh sách học sinh" />
      </div>
      {err && <p className="msg err" style={{ margin: 0 }}>{err}</p>}
      {rows.length > 0 && (
        <div className="lh-prev">
          <b>Đọc được {rows.length} em · {fresh.length} em mới</b>{dup.length > 0 && <span className="muted"> · {dup.length} em đã có trong lớp sẽ bỏ qua ({dup.slice(0, 5).join(', ')}{dup.length > 5 ? '…' : ''})</span>}
          <ol>{fresh.slice(0, 60).map((r, i) => <li key={i}>{r.name}{r.ma && <small className="muted"> · {r.ma}</small>}</li>)}{fresh.length > 60 && <li className="muted">… và {fresh.length - 60} em nữa</li>}</ol>
        </div>
      )}
      <div className="row">
        <button className="btn small" disabled={!fresh.length} onClick={() => onAdd(fresh)}><Icon name="plus" size={14} />Thêm {fresh.length || ''} em vào lớp</button>
        <button className="btn ghost small" onClick={() => rosterTemplate(lopName)}><Icon name="download" size={14} />Tải file mẫu (.xlsx)</button>
        <button className="btn ghost small" onClick={onClose}>Đóng</button>
      </div>
    </div>
  );
}

/* ================= Nhập điểm ================= */
function Scores({ lop, uid, say }: { lop: DayLop; uid: string; say: Say }) {
  const [hs, setHs] = useState<HocSinh[] | null>(null);
  const [bais, setBais] = useState<BaiDiem[] | null>(null);
  const [counts, setCounts] = useState<Map<number, { n: number; avg: number | null }>>(new Map());
  const [sel, setSel] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [form, setForm] = useState<null | { id?: number; ngay: string; ten: string; thang: string; note: string }>(null);
  const load = async (pick?: number) => {
    try {
      const [h, b] = await Promise.all([
        must(sb.from('hoc_sinh').select('*').eq('lop_id', lop.id).order('sort_order').order('id')),
        must(sb.from('bai_diem').select('*').eq('lop_id', lop.id).order('ngay', { ascending: false }).order('id', { ascending: false }).limit(500)),
      ]);
      const bs = b as BaiDiem[];
      setHs(h as HocSinh[]); setBais(bs);
      const ds = await inChunks<Pick<Diem, 'bai_id' | 'diem'>>(bs.map(x => x.id), part => sb.from('diem').select('bai_id,diem').in('bai_id', part));
      const m = new Map<number, { n: number; avg: number | null }>();
      bs.forEach(x => { const v = ds.filter(d => d.bai_id === x.id && d.diem != null).map(d => to10(Number(d.diem), Number(x.thang_diem))); m.set(x.id, { n: v.length, avg: avg(v) }); });
      setCounts(m);
      setSel(s => pick ?? (s && bs.some(x => x.id === s) ? s : bs[0]?.id ?? null));
    } catch (e) { setErr(String((e as Error).message)); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <Msg text={isMissing(err) ? LH_MISSING : err} kind="err" />;
  if (!hs || !bais) return <Loading />;
  const bai = bais.find(b => b.id === sel) || null;
  const t = today();

  const openNew = () => {
    const n = bais.filter(b => b.ngay === t).length;
    setForm({ ngay: t, ten: `Bài ${n + 1}`, thang: String(bais[0] ? Number(bais[0].thang_diem) : 10).replace('.', ','), note: '' });
  };
  const saveBai = async () => {
    if (!form) return;
    const thang = parseScore(form.thang);
    if (!form.ngay) return say('Chọn ngày kiểm tra.', 'err');
    if (!form.ten.trim()) return say('Đặt tên bài, ví dụ “Bài 1”, “15 phút”.', 'err');
    if (thang == null || !isFinite(thang) || thang <= 0 || thang > 1000) return say('Thang điểm phải là số lớn hơn 0 (thường là 10).', 'err');
    const row = { ngay: form.ngay, ten: form.ten.trim().slice(0, 80), thang_diem: thang, note: form.note.trim().slice(0, 200) };
    const res = form.id
      ? await sb.from('bai_diem').update(row).eq('id', form.id).select().single()
      : await sb.from('bai_diem').insert({ ...row, owner_id: uid, lop_id: lop.id }).select().single();
    if (res.error) return say('Không lưu được: ' + res.error.message, 'err');
    say(form.id ? 'Đã sửa bài kiểm tra' : `Đã tạo ${row.ten} · ${shortDay(row.ngay)} — nhập điểm bên dưới`);
    setForm(null); load((res.data as BaiDiem).id);
  };
  const delBai = async (b: BaiDiem) => {
    if (!confirm(`Xóa “${b.ten}” ngày ${shortDay(b.ngay)} cùng toàn bộ điểm của bài này?`)) return;
    const { error } = await sb.from('bai_diem').delete().eq('id', b.id);
    if (error) return say(error.message, 'err');
    say('Đã xóa bài kiểm tra'); load();
  };

  // nhóm bài theo ngày
  const days = [...new Set(bais.map(b => b.ngay))];
  return (
    <div className="lh-scores">
      <aside className="card lh-block lh-bais">
        <div className="lh-bh">
          <i className="lh-ico"><Icon name="exam" size={20} /></i>
          <div><h3>Bài kiểm tra</h3><small>Lớp {lop.name} · {bais.length} bài</small></div>
          {!form && <button className="btn small" onClick={openNew}><Icon name="plus" size={15} />Bài mới</button>}
        </div>
        {form && (
          <div className="lh-baiform" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); saveBai(); } if (e.key === 'Escape') setForm(null); }}>
            <label className="f">Ngày<input className="in" type="date" value={form.ngay} onChange={e => setForm({ ...form, ngay: e.target.value })} /></label>
            <label className="f">Tên bài<input className="in" autoFocus value={form.ten} maxLength={80} onChange={e => setForm({ ...form, ten: e.target.value })} placeholder="Bài 1 / 15 phút / Vocabulary" /></label>
            <label className="f">Thang điểm<input className="in" inputMode="decimal" value={form.thang} onChange={e => setForm({ ...form, thang: e.target.value })} placeholder="10" /></label>
            <label className="f">Ghi chú<input className="in" value={form.note} maxLength={200} onChange={e => setForm({ ...form, note: e.target.value })} placeholder="Unit 5, nghe…" /></label>
            <div className="row"><button className="btn small" onClick={saveBai}><Icon name="check" size={14} />{form.id ? 'Lưu' : 'Tạo bài'}</button><button className="btn ghost small" onClick={() => setForm(null)}>Hủy</button></div>
          </div>
        )}
        {!bais.length && !form && <p className="muted" style={{ margin: 0 }}>Chưa có bài kiểm tra nào. Bấm <b>Bài mới</b> — mỗi ngày tạo 1–2 bài rồi nhập điểm.</p>}
        <div className="lh-baislist">
          {days.map(d => (
            <div key={d} className="lh-day">
              <p className={'lh-dayh' + (d === t ? ' today' : '')}>{dayLabel(d)}{d === t && <em>Hôm nay</em>}</p>
              {bais.filter(b => b.ngay === d).map(b => {
                const c = counts.get(b.id);
                return (
                  <button key={b.id} className={'lh-bai' + (b.id === sel ? ' on' : '')} onClick={() => setSel(b.id)} aria-pressed={b.id === sel}>
                    <b>{b.ten}</b>
                    <small>{c?.n || 0}/{hs.filter(h => h.active).length} điểm{c?.avg != null ? ` · TB ${f1(c.avg)}` : ''}{Number(b.thang_diem) !== 10 ? ` · thang ${fmtScore(Number(b.thang_diem))}` : ''}</small>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </aside>
      <div className="stack">
        {!hs.filter(h => h.active).length ? <p className="card muted">Lớp chưa có học sinh — sang tab <b>Học sinh</b> để nhập danh sách trước.</p>
          : bai ? <ScoreSheet key={bai.id} bai={bai} lop={lop} hs={hs} uid={uid} say={say} onSaved={() => load(bai.id)}
              onEdit={() => setForm({ id: bai.id, ngay: bai.ngay, ten: bai.ten, thang: fmtScore(Number(bai.thang_diem)), note: bai.note })} onDelete={() => delBai(bai)} />
            : <p className="card muted">Chọn hoặc tạo một bài kiểm tra ở cột bên trái để nhập điểm.</p>}
      </div>
    </div>
  );
}

type Draft = { d: string; n: string };
function ScoreSheet({ bai, lop, hs, uid, say, onSaved, onEdit, onDelete }: {
  bai: BaiDiem; lop: DayLop; hs: HocSinh[]; uid: string; say: Say; onSaved: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const thang = Number(bai.thang_diem);
  const [old, setOld] = useState<Diem[] | null>(null);
  const [dr, setDr] = useState<Record<number, Draft>>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tool, setTool] = useState<'' | 'imp' | 'online'>('');
  const refs = useRef<Record<number, HTMLInputElement | null>>({});
  useEffect(() => {
    must(sb.from('diem').select('*').eq('bai_id', bai.id)).then(d => {
      const ds = d as Diem[]; setOld(ds);
      const m: Record<number, Draft> = {}; ds.forEach(x => { m[x.hs_id] = { d: fmtScore(x.diem == null ? null : Number(x.diem)), n: x.note }; }); setDr(m);
    }).catch(e => say(String(e.message || e), 'err'));
  }, [bai.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  if (!old) return <Loading />;

  // học sinh hiện tại + em đã nghỉ nhưng có điểm trong bài này
  const rows = hs.filter(h => h.active || old.some(d => d.hs_id === h.id));
  const set = (id: number, p: Partial<Draft>) => { setDr(m => ({ ...m, [id]: { ...(m[id] || { d: '', n: '' }), ...p } })); setDirty(true); };
  const bad = (s: string) => { const v = parseScore(s); return v != null && (Number.isNaN(v) || v < 0 || v > thang); };
  const vals = rows.map(h => parseScore(dr[h.id]?.d || '')).filter((v): v is number => v != null && !Number.isNaN(v) && v >= 0 && v <= thang);
  const errs = rows.filter(h => bad(dr[h.id]?.d || ''));
  const fillDown = (start: number, text: string) => {
    const lines = text.replace(/\r/g, '').split('\n').map(l => l.split('\t')[0].trim());
    if (lines.at(-1) === '') lines.pop();
    setDr(m => { const n = { ...m }; lines.forEach((v, k) => { const h = rows[start + k]; if (h) n[h.id] = { d: v, n: n[h.id]?.n || '' }; }); return n; });
    setDirty(true);
  };
  const save = async () => {
    if (errs.length) return say(`Còn ${errs.length} ô điểm sai (không phải số hoặc lớn hơn thang ${fmtScore(thang)}).`, 'err');
    setBusy(true);
    const ups: { owner_id: string; bai_id: number; hs_id: number; diem: number | null; note: string; updated_at: string }[] = [], dels: number[] = [];
    rows.forEach(h => {
      const x = dr[h.id], v = parseScore(x?.d || ''), note = (x?.n || '').trim().slice(0, 200), was = old.find(d => d.hs_id === h.id);
      if (v == null && !note) { if (was) dels.push(was.id); return; }
      if (was && (was.diem == null ? null : Number(was.diem)) === v && was.note === note) return;
      ups.push({ owner_id: uid, bai_id: bai.id, hs_id: h.id, diem: v, note, updated_at: new Date().toISOString() });
    });
    const r1 = ups.length ? await sb.from('diem').upsert(ups, { onConflict: 'bai_id,hs_id' }) : { error: null };
    const r2 = dels.length ? await sb.from('diem').delete().in('id', dels) : { error: null };
    setBusy(false);
    if (r1.error || r2.error) return say('Không lưu được: ' + (r1.error || r2.error)!.message, 'err');
    setDirty(false); say(`Đã lưu điểm ${bai.ten} · ${shortDay(bai.ngay)}`);
    const d = await must(sb.from('diem').select('*').eq('bai_id', bai.id)); setOld(d as Diem[]); onSaved();
  };
  /** điền điểm theo tên (từ file / bài online) — chưa lưu, chờ bấm Lưu */
  const fillByName = (pairs: { name: string; diem: number | null }[]) => {
    const byKey = new Map(rows.map(h => [nameKey(h.name), h]));
    const miss: string[] = [], hits: { id: number; d: string }[] = [];
    pairs.forEach(p => { const h = byKey.get(nameKey(p.name)); if (h) hits.push({ id: h.id, d: fmtScore(p.diem) }); else miss.push(p.name); });
    setDr(m => { const n = { ...m }; hits.forEach(x => { n[x.id] = { d: x.d, n: n[x.id]?.n || '' }; }); return n; });
    setDirty(true); setTool('');
    return { hit: hits.length, miss };
  };

  return (
    <section className="card lh-block">
      <div className="lh-bh">
        <i className="lh-ico"><Icon name="edit" size={20} /></i>
        <div><h3>{bai.ten} <span className="muted">· {dayLabel(bai.ngay)}</span></h3><small>Lớp {lop.name} · thang điểm {fmtScore(thang)}{bai.note ? ` · ${bai.note}` : ''}</small></div>
        <button className="icon-btn" onClick={onEdit} aria-label="Sửa bài kiểm tra"><Icon name="edit" size={15} /></button>
        <button className="icon-btn" onClick={onDelete} aria-label="Xóa bài kiểm tra"><Icon name="trash" size={15} /></button>
      </div>
      <div className="row lh-tools">
        <button className={'btn ghost small' + (tool === 'imp' ? ' on' : '')} onClick={() => setTool(tool === 'imp' ? '' : 'imp')}><Icon name="upload" size={14} />Nhập điểm từ Excel / dán</button>
        <button className={'btn ghost small' + (tool === 'online' ? ' on' : '')} onClick={() => setTool(tool === 'online' ? '' : 'online')}><Icon name="aplus" size={14} />Lấy từ bài kiểm tra online</button>
        <span className="lh-sum">{vals.length}/{rows.length} em có điểm{vals.length ? <> · TB <b>{f1(avg(vals.map(v => to10(v, thang))))}</b> · cao nhất {fmtScore(Math.max(...vals))} · thấp nhất {fmtScore(Math.min(...vals))}</> : ''}</span>
      </div>
      {tool === 'imp' && <ScoreImport thang={thang} onTemplate={() => saveXlsx([
        { name: 'Bảng điểm', rows: [['STT', 'Họ và tên', 'Điểm'], ...rows.map((h, i) => [String(i + 1), h.name, dr[h.id]?.d || ''])], widths: [7, 34, 12] },
        { name: 'Hướng dẫn', widths: [100], rows: [[`Bảng điểm ${bai.ten} · ${shortDay(bai.ngay)} · lớp ${lop.name}`], [`Gõ điểm vào cột “Điểm” (thang ${fmtScore(thang)}; dùng dấu phẩy hoặc chấm: 8,5 hay 8.5). Để trống = chưa có điểm.`], ['Không cần giữ đúng thứ tự dòng: hệ thống khớp theo họ tên (không phân biệt dấu, hoa/thường).'], ['Lưu file rồi bấm “Nhập điểm từ Excel / dán” → chọn file → “Điền điểm theo tên” → kiểm tra → Lưu điểm.']] },
      ], `diem-${slug(lop.name)}-${bai.ngay}-${slug(bai.ten)}.xlsx`)} onFill={p => { const r = fillByName(p); say(`Đã điền ${r.hit} điểm theo tên${r.miss.length ? ` · không khớp tên: ${r.miss.slice(0, 6).join(', ')}${r.miss.length > 6 ? '…' : ''}` : ''} — kiểm tra rồi bấm Lưu điểm.`, r.miss.length ? 'err' : 'ok'); }} onClose={() => setTool('')} />}
      {tool === 'online' && <OnlineImport lop={lop} thang={thang} onFill={(p, testId) => {
        const r = fillByName(p);
        sb.from('bai_diem').update({ test_id: testId }).eq('id', bai.id).then(() => undefined);
        say(`Đã điền ${r.hit} điểm từ bài online${r.miss.length ? ` · tên trong bài online không có trong lớp: ${r.miss.slice(0, 6).join(', ')}${r.miss.length > 6 ? '…' : ''}` : ''} — kiểm tra rồi bấm Lưu điểm.`, r.miss.length ? 'err' : 'ok');
      }} onClose={() => setTool('')} />}
      <div style={{ overflow: 'auto' }}>
        <table className="t lh-sheet">
          <thead><tr><th className="n">STT</th><th>Họ và tên</th><th className="lh-dcol">Điểm <small>/ {fmtScore(thang)}</small></th><th>Ghi chú <small className="muted">(vắng, kiểm tra lại…)</small></th></tr></thead>
          <tbody>
            {rows.map((h, i) => {
              const x = dr[h.id] || { d: '', n: '' };
              return (
                <tr key={h.id} className={h.active ? '' : 'lh-off'}>
                  <td className="n">{i + 1}</td>
                  <td><b>{h.name}</b>{!h.active && <small className="muted"> (đã nghỉ)</small>}</td>
                  <td className="lh-dcol"><input ref={el => { refs.current[i] = el; }} className={'in lh-din' + (bad(x.d) ? ' bad' : '')} inputMode="decimal" value={x.d} aria-label={`Điểm của ${h.name}`}
                    onChange={e => set(h.id, { d: e.target.value })}
                    onPaste={e => { const tx = e.clipboardData.getData('text'); if (/\n/.test(tx.trim())) { e.preventDefault(); fillDown(i, tx); } }}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); refs.current[i + 1]?.focus(); refs.current[i + 1]?.select(); } if (e.key === 'ArrowUp') { e.preventDefault(); refs.current[i - 1]?.focus(); refs.current[i - 1]?.select(); } }} /></td>
                  <td><input className="in" value={x.n} maxLength={200} onChange={e => set(h.id, { n: e.target.value })} aria-label={`Ghi chú của ${h.name}`} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="row lh-savebar">
        <button className="btn" onClick={save} disabled={busy || !dirty}><Icon name="check" size={16} />{busy ? 'Đang lưu…' : dirty ? 'Lưu điểm' : 'Đã lưu'}</button>
        {dirty && <span className="chip warn">Chưa lưu</span>}
        {errs.length > 0 && <span className="msg err" style={{ margin: 0 }}>{errs.length} ô điểm sai: {errs.slice(0, 4).map(h => h.name).join(', ')}</span>}
        <small className="muted">Enter / ↓ sang em tiếp theo. Dán cả cột điểm từ Excel vào ô đầu tiên để điền một lượt. Để trống = chưa có điểm.</small>
      </div>
    </section>
  );
}

function ScoreImport({ thang, onFill, onClose, onTemplate }: { thang: number; onTemplate: () => void; onFill: (p: { name: string; diem: number | null }[]) => void; onClose: () => void }) {
  const [paste, setPaste] = useState('');
  const [file, setFile] = useState<{ name: string; grid: Grid } | null>(null);
  const [err, setErr] = useState('');
  const grid = file?.grid || (paste.trim() ? readText(paste) : []);
  const res = grid.length ? parseScores(grid) : null;
  const ok = (res?.rows || []).filter(r => r.diem != null && !Number.isNaN(r.diem) && r.diem >= 0 && r.diem <= thang);
  const wrong = (res?.rows || []).filter(r => r.raw && !ok.includes(r));
  const onFile = async (f?: File) => { if (!f) return; setErr(''); try { setFile({ name: f.name, grid: await gridOf(f) }); setPaste(''); } catch (e) { setFile(null); setErr(String((e as Error).message)); } };
  return (
    <div className="lh-tool">
      <div className="lh-tool-src">
        <label className="kt-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
          <Icon name="upload" size={22} />
          <span><b>{file ? 'Chọn file khác' : 'Chọn file điểm (.xlsx, .csv)'}</b> hoặc kéo thả</span>
          <small>{file ? file.name : 'Cột “Họ và tên” + cột “Điểm” — khớp theo tên, không cần đúng thứ tự'}</small>
          <input type="file" accept=".xlsx,.csv,.txt,.tsv" onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} aria-label="Chọn file điểm" />
        </label>
        <textarea className="in" rows={5} value={paste} onChange={e => { setPaste(e.target.value); setFile(null); }} placeholder={'Hoặc dán 2 cột từ Excel: Họ tên ⇥ Điểm\nNguyễn Văn An\t8,5\nTrần Thị Bình\t9'} aria-label="Dán bảng điểm" />
      </div>
      {err && <p className="msg err" style={{ margin: 0 }}>{err}</p>}
      {res && (res.rows.length ? (
        <p className="lh-prev" style={{ margin: 0 }}><b>{ok.length} điểm hợp lệ</b> (cột điểm: {res.scoreCol || '—'}){wrong.length > 0 && <span className="bad"> · {wrong.length} điểm sai bỏ qua: {wrong.slice(0, 4).map(r => `${r.name} (${r.raw})`).join(', ')}</span>}</p>
      ) : <p className="msg err" style={{ margin: 0 }}>Không thấy cột họ tên và cột điểm.</p>)}
      <div className="row">
        <button className="btn small" disabled={!ok.length} onClick={() => onFill(ok.map(r => ({ name: r.name, diem: r.diem })))}><Icon name="check" size={14} />Điền {ok.length || ''} điểm theo tên</button>
        <button className="btn ghost small" onClick={onTemplate}><Icon name="download" size={14} />Tải file mẫu (có sẵn tên lớp)</button>
        <button className="btn ghost small" onClick={onClose}>Đóng</button>
      </div>
    </div>
  );
}

type TestLite = { id: string; title: string; created_at: string; settings: { classes?: string[] } | null };
type AttLite = { name: string; classroom: string; score: number | null; max_score: number | null; finished_at: string | null };
function OnlineImport({ lop, thang, onFill, onClose }: { lop: DayLop; thang: number; onFill: (p: { name: string; diem: number | null }[], testId: string) => void; onClose: () => void }) {
  const [tests, setTests] = useState<TestLite[] | null>(null);
  const [tid, setTid] = useState('');
  const [atts, setAtts] = useState<AttLite[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    must(sb.from('tests').select('id,title,created_at,settings').order('created_at', { ascending: false }).limit(300))
      .then(d => {
        const ts = d as TestLite[], k = nameKey(lop.name);
        // đề có chọn lớp này lên đầu
        setTests([...ts.filter(t => (t.settings?.classes || []).some(c => nameKey(c) === k)), ...ts.filter(t => !(t.settings?.classes || []).some(c => nameKey(c) === k))]);
      }).catch(e => setErr(String(e.message || e)));
  }, [lop.name]);
  useEffect(() => {
    if (!tid) { setAtts(null); return; }
    setAtts(null);
    must(sb.from('test_attempts').select('name,classroom,score,max_score,finished_at').eq('test_id', tid).not('finished_at', 'is', null).limit(3000))
      .then(d => setAtts(d as AttLite[])).catch(e => setErr(String(e.message || e)));
  }, [tid]);
  const mine = (atts || []).filter(a => nameKey(a.classroom) === nameKey(lop.name));
  // mỗi em lấy lượt điểm cao nhất, quy về thang của bài
  const best = new Map<string, { name: string; diem: number }>();
  mine.forEach(a => {
    if (a.score == null || !a.max_score) return;
    const v = Math.round((a.score / a.max_score) * thang * 100) / 100, k = nameKey(a.name), o = best.get(k);
    if (!o || v > o.diem) best.set(k, { name: a.name.trim(), diem: v });
  });
  const k = nameKey(lop.name);
  return (
    <div className="lh-tool">
      {err && <p className="msg err" style={{ margin: 0 }}>{err}</p>}
      <label className="f">Bài kiểm tra online
        <select className="in" value={tid} onChange={e => setTid(e.target.value)} disabled={!tests}>
          <option value="">{tests ? '— Chọn bài —' : 'Đang tải…'}</option>
          {(tests || []).map(t => <option key={t.id} value={t.id}>{(t.settings?.classes || []).some(c => nameKey(c) === k) ? '★ ' : ''}{t.title}</option>)}
        </select>
      </label>
      {tid && !atts && <p className="muted" style={{ margin: 0 }}>Đang tải kết quả…</p>}
      {atts && <p className="lh-prev" style={{ margin: 0 }}>
        {mine.length ? <><b>{best.size} em lớp {lop.name}</b> đã nộp bài ({mine.length} lượt; em làm nhiều lần lấy lượt cao nhất). Điểm quy về thang {fmtScore(thang)}.</>
          : <span className="bad">Chưa có em nào chọn lớp {lop.name} nộp bài này{atts.length ? ` (bài có ${atts.length} lượt nộp ở lớp khác)` : ''}.</span>}
      </p>}
      <div className="row">
        <button className="btn small" disabled={!best.size} onClick={() => onFill([...best.values()], tid)}><Icon name="check" size={14} />Điền {best.size || ''} điểm theo tên</button>
        <button className="btn ghost small" onClick={onClose}>Đóng</button>
      </div>
      <small className="muted">★ = bài có chọn lớp {lop.name} ở “Lớp làm bài”. Khớp theo tên học sinh (không phân biệt dấu, hoa/thường) — em gõ tên khác danh sách sẽ được báo.</small>
    </div>
  );
}

/* ================= Báo cáo ================= */
function Report({ lops, first, uid }: { lops: DayLop[]; first: number | null; uid: string }) {
  const [preset, setPreset] = useState<'thang' | 'thang-truoc' | 'tuan' | '7' | '30' | 'tuy'>('thang');
  const [from, setFrom] = useState(rangeOf('thang').from);
  const [to, setTo] = useState(rangeOf('thang').to);
  const [lopId, setLopId] = useState<number | null>(first);
  const [stu, setStu] = useState<number | null>(null);
  const [sort, setSort] = useState<'stt' | 'avg' | 'name'>('stt');
  const [data, setData] = useState<RepData | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'bang' | 'bieu-do'>('bang');

  useEffect(() => { if (preset !== 'tuy') { const r = rangeOf(preset); setFrom(r.from); setTo(r.to); } }, [preset]);
  useEffect(() => { setStu(null); }, [lopId]);
  useEffect(() => {
    if (!from || !to || from > to) return;
    let alive = true; setData(null); setErr('');
    (async () => {
      const ids = lopId ? [lopId] : lops.map(l => l.id);
      let q = sb.from('bai_diem').select('*').eq('owner_id', uid).gte('ngay', from).lte('ngay', to).order('ngay').order('id');
      q = lopId ? q.eq('lop_id', lopId) : q.in('lop_id', ids);
      const bais = (await must(q)) as BaiDiem[];
      const hs = await inChunks<HocSinh>(ids, part => sb.from('hoc_sinh').select('*').in('lop_id', part).order('sort_order').order('id'));
      const ds = await inChunks<Diem>(bais.map(b => b.id), part => sb.from('diem').select('*').in('bai_id', part));
      const lopOf = new Map(lops.map(l => [l.id, l]));
      const baiOf = new Map(bais.map(b => [b.id, b]));
      const rows: RepRow[] = hs.map(h => {
        const mine = ds.filter(d => d.hs_id === h.id);
        const cells = new Map(mine.map(d => [d.bai_id, d]));
        const scores10 = mine.filter(d => d.diem != null).map(d => to10(Number(d.diem), Number(baiOf.get(d.bai_id)!.thang_diem)));
        return { hs: h, lop: lopOf.get(h.lop_id)!, cells, scores10, avg: avg(scores10) };
      }).filter(r => r.lop && (r.hs.active || r.cells.size));
      if (alive) setData({ bais, rows, lopOf });
    })().catch(e => { if (alive) setErr(String(e.message || e)); });
    return () => { alive = false; };
  }, [from, to, lopId, uid, lops]);

  const shownRows = useMemo(() => {
    if (!data) return [];
    const r = data.rows.filter(x => !stu || x.hs.id === stu);
    return sort === 'avg' ? [...r].sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1))
      : sort === 'name' ? [...r].sort((a, b) => (a.hs.name.trim().split(/\s+/).at(-1) || '').localeCompare(b.hs.name.trim().split(/\s+/).at(-1) || '', 'vi') || a.hs.name.localeCompare(b.hs.name, 'vi'))
        : [...r].sort((a, b) => loaiOrder(a.lop.loai) - loaiOrder(b.lop.loai) || a.lop.sort_order - b.lop.sort_order || a.hs.sort_order - b.hs.sort_order);
  }, [data, stu, sort]);

  const lop = lopId ? lops.find(l => l.id === lopId) : null;
  const stuList = data ? data.rows.filter(r => r.lop.id === lopId) : [];
  const all = data ? data.rows.flatMap(r => r.scores10) : [];
  const avgAll = avg(all);
  const withAvg = data ? data.rows.filter(r => r.avg != null) : [];
  const pass = withAvg.filter(r => r.avg! >= 5).length;
  const title = `Báo cáo điểm ${lop ? 'lớp ' + lop.name : 'tất cả lớp'} · ${shortDay(from)}/${from.slice(0, 4)} – ${shortDay(to)}/${to.slice(0, 4)}`;

  const csv = () => {
    if (!data) return;
    const esc = (v: unknown) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const head = ['STT', ...(lop ? [] : ['Lớp']), 'Họ và tên', ...data.bais.map(b => `${shortDay(b.ngay)} ${b.ten}${Number(b.thang_diem) !== 10 ? ` (/${fmtScore(Number(b.thang_diem))})` : ''}${lop ? '' : ` [${data.lopOf.get(b.lop_id)?.name || ''}]`}`), 'Số bài có điểm', 'Điểm TB (thang 10)', 'Cao nhất', 'Thấp nhất', 'Xếp loại'];
    const lines = shownRows.map((r, i) => [i + 1, ...(lop ? [] : [r.lop.name]), r.hs.name, ...data.bais.map(b => { const d = r.cells.get(b.id); return d ? (d.diem == null ? d.note || '' : fmtScore(Number(d.diem))) : ''; }),
      r.scores10.length, r.avg == null ? '' : f1(r.avg), r.scores10.length ? f1(Math.max(...r.scores10)) : '', r.scores10.length ? f1(Math.min(...r.scores10)) : '', bandOf(r.avg)?.label || ''].map(esc).join(','));
    const blob = new Blob(['﻿' + [esc(title), '', head.map(esc).join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `bao-cao-diem-${lop ? nameKey(lop.name).replace(/[^a-z0-9]+/g, '-') : 'tat-ca'}-${from}-${to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="stack lh-report">
      <div className="card lh-filters no-print">
        <label className="f">Thời gian
          <select className="in" value={preset} onChange={e => setPreset(e.target.value as typeof preset)}>
            <option value="thang">Tháng này</option><option value="thang-truoc">Tháng trước</option><option value="tuan">Tuần này</option>
            <option value="7">7 ngày qua</option><option value="30">30 ngày qua</option><option value="tuy">Tự chọn…</option>
          </select>
        </label>
        <label className="f">Từ ngày<input className="in" type="date" value={from} onChange={e => { setFrom(e.target.value); setPreset('tuy'); }} /></label>
        <label className="f">Đến ngày<input className="in" type="date" value={to} onChange={e => { setTo(e.target.value); setPreset('tuy'); }} /></label>
        <div className="f">Lớp<LopSelect lops={lops} value={lopId} onChange={setLopId} all /></div>
        <label className="f">Học sinh
          <select className="in" value={stu ?? ''} onChange={e => setStu(e.target.value ? Number(e.target.value) : null)} disabled={!lopId}>
            <option value="">{lopId ? 'Cả lớp' : 'Chọn một lớp trước'}</option>
            {stuList.map(r => <option key={r.hs.id} value={r.hs.id}>{r.hs.name}</option>)}
          </select>
        </label>
        <label className="f">Sắp xếp
          <select className="in" value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
            <option value="stt">Theo danh sách lớp</option><option value="avg">Điểm TB cao trước</option><option value="name">Theo tên A → Z</option>
          </select>
        </label>
      </div>
      {from > to && <Msg text="Ngày bắt đầu phải trước ngày kết thúc." kind="err" />}
      {err ? <Msg text={isMissing(err) ? LH_MISSING : err} kind="err" /> : !data ? <Loading /> : <>
        <h2 className="lh-print-title">{title}</h2>
        <div className="lh-tiles">
          <div><span>Bài kiểm tra</span><b>{data.bais.length}</b><em>{new Set(data.bais.map(b => b.ngay)).size} ngày</em></div>
          <div><span>Học sinh có điểm</span><b>{withAvg.length}</b><em>trên {data.rows.length} em</em></div>
          <div><span>Điểm trung bình</span><b>{f1(avgAll)}</b><em>thang 10 · {all.length} lượt điểm</em></div>
          <div><span>Đạt từ 5 trở lên</span><b>{withAvg.length ? Math.round((pass / withAvg.length) * 100) + '%' : '—'}</b><em>{pass}/{withAvg.length} em</em></div>
        </div>
        <div className="row no-print lh-viewbar">
          <div className="kt-kinds" role="radiogroup" aria-label="Kiểu xem">
            <button role="radio" aria-checked={view === 'bang'} className={view === 'bang' ? 'on' : ''} onClick={() => setView('bang')}>Bảng điểm (dạng cột)</button>
            <button role="radio" aria-checked={view === 'bieu-do'} className={view === 'bieu-do' ? 'on' : ''} onClick={() => setView('bieu-do')}>Biểu đồ</button>
          </div>
          <span style={{ marginLeft: 'auto' }} className="row">
            <button className="btn ghost small" onClick={() => window.print()} disabled={!data.bais.length}><Icon name="print" size={15} />In</button>
            <button className="btn small" onClick={csv} disabled={!data.bais.length}><Icon name="download" size={15} />Xuất Excel (CSV)</button>
          </span>
        </div>
        {!data.bais.length ? <p className="card muted">Không có bài kiểm tra nào {lop ? `của lớp ${lop.name} ` : ''}trong khoảng thời gian này. Tạo bài và nhập điểm ở tab <b>Nhập điểm</b>.</p>
          : view === 'bang' ? <ScoreTable data={data} rows={shownRows} showLop={!lop} />
            : <LhCharts data={data} rows={shownRows} stu={stu ? data.rows.find(r => r.hs.id === stu) || null : null} perBai={!!lop} />}
      </>}
    </div>
  );
}

function ScoreTable({ data, rows, showLop }: { data: RepData; rows: RepRow[]; showLop: boolean }) {
  const colAvg = (b: BaiDiem) => avg(data.rows.map(r => r.cells.get(b.id)?.diem).filter((v): v is number => v != null).map(v => to10(Number(v), Number(b.thang_diem))));
  return (
    <div className="card lh-tablecard">
      <div className="lh-tablewrap">
        <table className="t lh-rep">
          <thead>
            <tr>
              <th className="n lh-stick0">STT</th>{showLop && <th>Lớp</th>}<th className="lh-stick1">Họ và tên</th>
              {data.bais.map(b => <th key={b.id} className="lh-bcol" title={`${b.ten} · ${dayLabel(b.ngay)}${b.note ? ' · ' + b.note : ''}`}><b>{shortDay(b.ngay)}</b><small>{b.ten}{Number(b.thang_diem) !== 10 ? ` /${fmtScore(Number(b.thang_diem))}` : ''}</small>{showLop && <small className="muted">{data.lopOf.get(b.lop_id)?.name}</small>}</th>)}
              <th className="n">Số bài</th><th className="n">TB</th><th className="n">Cao nhất</th><th className="n">Thấp nhất</th><th>Xếp loại</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const band = bandOf(r.avg);
              return (
                <tr key={r.hs.id} className={r.hs.active ? '' : 'lh-off'}>
                  <td className="n lh-stick0">{i + 1}</td>{showLop && <td>{r.lop.name}</td>}<td className="lh-stick1"><b>{r.hs.name}</b></td>
                  {data.bais.map(b => {
                    const d = r.cells.get(b.id), other = b.lop_id !== r.lop.id;
                    const v = d?.diem == null ? null : to10(Number(d.diem), Number(b.thang_diem));
                    return <td key={b.id} className={'lh-c' + (other ? ' na' : '') + (v != null && v < 5 ? ' low' : '')} title={d?.note || undefined}>
                      {other ? '' : d ? (d.diem == null ? <span className="muted">{d.note ? d.note.slice(0, 6) : '—'}</span> : fmtScore(Number(d.diem))) : ''}{d?.note && d.diem != null ? <i aria-hidden="true">•</i> : null}
                    </td>;
                  })}
                  <td className="n">{r.scores10.length || ''}</td>
                  <td className="n"><b>{f1(r.avg)}</b></td>
                  <td className="n">{r.scores10.length ? f1(Math.max(...r.scores10)) : ''}</td>
                  <td className="n">{r.scores10.length ? f1(Math.min(...r.scores10)) : ''}</td>
                  <td>{band && <span className={'lh-band b-' + band.key}>{band.label}</span>}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr><td className="lh-stick0" />{showLop && <td />}<td className="lh-stick1"><b>TB lớp (thang 10)</b></td>{data.bais.map(b => <td key={b.id} className="lh-c"><b>{f1(colAvg(b))}</b></td>)}<td /><td className="n"><b>{f1(avg(rows.flatMap(r => r.scores10)))}</b></td><td /><td /><td /></tr>
          </tfoot>
        </table>
      </div>
      <p className="muted small" style={{ margin: '8px 0 0' }}>Ô ghi điểm theo thang của từng bài; TB, cao nhất, thấp nhất, xếp loại quy về thang 10. Ô tô đỏ: dưới 5. • = có ghi chú. Xếp loại: {BANDS.map(b => `${b.label} ${b.sub}`).join(' · ')}.</p>
    </div>
  );
}
