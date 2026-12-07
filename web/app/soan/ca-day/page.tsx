'use client';
import { useEffect, useMemo, useState } from 'react';
import { sb, must } from '@/lib/supabase';
import { fold } from '@/lib/util';
import {
  BUOI, LOAI_LABEL, LOAI_SUB, THU, THU_NGAN, addDays, addMonths, buoiLabel, dayLabel, money, monthLabel, monthOf, monthRange,
  num, parseDay, parseMoney, shortDay, today, type Buoi, type CaDay, type DayLop, type Loai,
} from '@/lib/caday';
import { useClassNames } from '@/lib/danhmuc';
import { useMe } from '@/components/Auth';
import { Loading, Msg } from '@/components/ui';
import { Icon } from '@/components/Icon';

type Tab = Loai | 'bao-cao';
const TABS: { key: Tab; label: string; sub: string; icon: string }[] = [
  { key: 'chinh', label: LOAI_LABEL.chinh, sub: LOAI_SUB.chinh, icon: 'school' },
  { key: 'them', label: LOAI_LABEL.them, sub: LOAI_SUB.them, icon: 'teacher' },
  { key: 'bao-cao', label: 'Báo cáo tháng', sub: 'số ca, lớp, ngày, tiền', icon: 'chart' },
];

export default function CaDayPage() {
  const me = useMe();
  const uid = me?.profile.id || '';
  const [tab, setTab] = useState<Tab>('chinh');
  const [date, setDate] = useState(today());
  const [repMonth, setRepMonth] = useState(monthOf(today()));
  const [classes, setClasses] = useState<DayLop[] | null>(null);
  const [entries, setEntries] = useState<CaDay[] | null>(null);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const month = tab === 'bao-cao' ? repMonth : monthOf(date);

  // nhớ tab đang mở + mở theo ?tab=
  useEffect(() => {
    const q = new URLSearchParams(location.search).get('tab') as Tab | null;
    const saved = (() => { try { return localStorage.getItem('ca-day-tab') as Tab | null; } catch { return null; } })();
    const t = q || saved; if (t && TABS.some(x => x.key === t)) setTab(t);
  }, []);
  useEffect(() => { try { localStorage.setItem('ca-day-tab', tab); } catch { /* bỏ qua */ } }, [tab]);

  const loadClasses = async () => {
    try { setClasses(await must(sb.from('day_lop').select('*').eq('owner_id', uid).order('sort_order').order('name')) as DayLop[]); }
    catch (e) { setErr(String((e as Error).message)); }
  };
  const loadEntries = async (ym = month) => {
    const { from, to } = monthRange(ym);
    try { setEntries(await must(sb.from('ca_day').select('*').eq('owner_id', uid).gte('ngay', from).lte('ngay', to).order('ngay')) as CaDay[]); }
    catch (e) { setErr(String((e as Error).message)); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (uid) loadClasses(); }, [uid]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (uid) { setEntries(null); loadEntries(month); } }, [uid, month]);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(''), toast.startsWith('!') ? 5000 : 1800); return () => clearTimeout(h); }, [toast]);

  if (!me) return <main className="wrap page"><Loading /></main>;
  if (err) return (
    <main className="wrap page stack"><h1>Ca dạy</h1>
      <Msg text={/day_lop|ca_day/.test(err) ? 'Chưa có bảng Ca dạy trên Supabase — cần chạy file supabase/019_ca_day.sql.' : err} kind="err" />
    </main>
  );

  const api = {
    uid, say: setToast, fail: (m: string) => setToast('!' + m),
    setEntries, reloadEntries: () => loadEntries(month), reloadClasses: loadClasses,
  };

  return (
    <main className="wrap page stack cd-page">
      <div className="kt-head-row no-print">
        <div>
          <p className="eyebrow" style={{ margin: 0 }}>Cá nhân</p>
          <h1 style={{ margin: '2px 0 0' }}>Ca <em>dạy</em></h1>
          <p className="muted" style={{ margin: '6px 0 0' }}>Mỗi ngày tích lớp đã dạy; cuối tháng xem báo cáo số ca, lớp, ngày và tiền.</p>
        </div>
      </div>
      <nav className="cd-tabs no-print" aria-label="Sheet ca dạy">
        {TABS.map(t => (
          <button key={t.key} className={tab === t.key ? 'on' : ''} aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
            <Icon name={t.icon} size={18} /><span>{t.label}<small>{t.sub}</small></span>
          </button>
        ))}
      </nav>
      {!classes || !entries ? <Loading /> : tab === 'bao-cao'
        ? <Report month={repMonth} setMonth={setRepMonth} classes={classes} entries={entries} api={api}
            open={(l, d) => { setDate(d); setTab(l); }} />
        : <Sheet key={tab} loai={tab} date={date} setDate={setDate} classes={classes} entries={entries} api={api} />}
      {toast && <div className={'cd-toast' + (toast.startsWith('!') ? ' err' : '')} role="status">{toast.replace(/^!/, '')}</div>}
    </main>
  );
}

type Api = {
  uid: string; say: (s: string) => void; fail: (s: string) => void;
  setEntries: React.Dispatch<React.SetStateAction<CaDay[] | null>>; reloadEntries: () => void; reloadClasses: () => Promise<void>;
};

/* ========== Sheet: tích lớp đã dạy trong ngày ========== */
function Sheet({ loai, date, setDate, classes, entries, api }: { loai: Loai; date: string; setDate: (d: string) => void; classes: DayLop[]; entries: CaDay[]; api: Api }) {
  const mine = classes.filter(c => c.loai === loai);
  const active = mine.filter(c => c.active);
  const dayRows = entries.filter(e => e.loai === loai && e.ngay === date);
  const byLop = new Map(dayRows.filter(e => e.lop_id).map(e => [e.lop_id!, e]));
  const orphan = dayRows.filter(e => !e.lop_id || !active.some(c => c.id === e.lop_id));
  const [manage, setManage] = useState(false);
  useEffect(() => { if (!mine.length) setManage(true); }, [mine.length]);
  const dayCa = dayRows.reduce((n, e) => n + e.so_ca, 0);
  const monthCa = entries.filter(e => e.loai === loai).reduce((n, e) => n + e.so_ca, 0);

  const tick = async (c: DayLop) => {
    const row = { owner_id: api.uid, lop_id: c.id, ngay: date, loai, ten_lop: c.name, so_ca: 1, buoi: c.buoi, don_gia: c.don_gia, note: '' };
    const { data, error } = await sb.from('ca_day').insert(row).select().single();
    if (error) { api.fail('Không lưu được: ' + error.message); api.reloadEntries(); return; }
    api.setEntries(es => [...(es || []), data as CaDay]); api.say(`✓ ${c.name} · ${shortDay(date)}`);
  };
  const untick = async (e: CaDay) => {
    api.setEntries(es => (es || []).filter(x => x.id !== e.id));
    const { error } = await sb.from('ca_day').delete().eq('id', e.id);
    if (error) { api.fail('Không xóa được: ' + error.message); api.reloadEntries(); } else api.say(`Đã bỏ ${e.ten_lop}`);
  };
  const patch = async (e: CaDay, p: Partial<CaDay>) => {
    api.setEntries(es => (es || []).map(x => (x.id === e.id ? { ...x, ...p } : x)));
    const { error } = await sb.from('ca_day').update({ ...p, updated_at: new Date().toISOString() }).eq('id', e.id);
    if (error) { api.fail('Không lưu được: ' + error.message); api.reloadEntries(); } else api.say('Đã lưu');
  };

  return (
    <div className="cd-sheet">
      <section className="card cd-day">
        <div className="cd-datebar">
          <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Ngày trước"><Icon name="prev" size={18} /></button>
          <label className="cd-date">
            <span>{dayLabel(date)}</span>
            <input type="date" value={date} onChange={e => e.target.value && setDate(e.target.value)} aria-label="Chọn ngày" />
          </label>
          <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Ngày sau"><Icon name="next" size={18} /></button>
          {date !== today() && <button className="btn ghost small" onClick={() => setDate(today())}>Hôm nay</button>}
          <span className="cd-daysum"><b>{dayCa}</b> ca hôm nay · <b>{monthCa}</b> ca {monthLabel(monthOf(date)).toLowerCase()}</span>
        </div>

        {!active.length ? (
          <p className="muted" style={{ margin: 0 }}>Chưa có lớp nào trong sheet {LOAI_LABEL[loai].toLowerCase()}. Thêm lớp ở phần “Lớp của tôi” bên dưới.</p>
        ) : (
          <ul className="cd-classes">
            {active.map(c => {
              const e = byLop.get(c.id);
              return (
                <li key={c.id} className={'cd-class' + (e ? ' on' : '')}>
                  <label className="cd-tick">
                    <input type="checkbox" checked={!!e} onChange={() => (e ? untick(e) : tick(c))} aria-label={`Đã dạy ${c.name}`} />
                    <span className="cd-box" aria-hidden="true">{e ? '✓' : ''}</span>
                    <span className="cd-name">{c.name}<small>{[buoiLabel(c.buoi), c.don_gia ? money(c.don_gia) + '/ca' : '', c.note].filter(Boolean).join(' · ')}</small></span>
                  </label>
                  {e && <EntryControls e={e} patch={patch} />}
                </li>
              );
            })}
          </ul>
        )}
        {orphan.length > 0 && (
          <div className="cd-orphan">
            <p className="muted small" style={{ margin: 0 }}>Ca của lớp đã ẩn hoặc đã xóa:</p>
            <ul className="cd-classes">{orphan.map(e => (
              <li key={e.id} className="cd-class on">
                <label className="cd-tick"><input type="checkbox" checked onChange={() => untick(e)} aria-label={`Bỏ ${e.ten_lop}`} /><span className="cd-box">✓</span><span className="cd-name">{e.ten_lop}</span></label>
                <EntryControls e={e} patch={patch} />
              </li>
            ))}</ul>
          </div>
        )}
      </section>

      <MonthCal date={date} setDate={setDate} entries={entries.filter(e => e.loai === loai)} />

      <section className="card cd-manage">
        <button className="cd-manage-h" onClick={() => setManage(v => !v)} aria-expanded={manage}>
          <Icon name="users" size={18} /><b>Lớp của tôi · {LOAI_LABEL[loai]}</b><span className="muted">({mine.length})</span><Icon name={manage ? 'up' : 'down'} size={16} />
        </button>
        {manage && <ClassManager loai={loai} classes={classes} api={api} />}
      </section>
    </div>
  );
}

function EntryControls({ e, patch }: { e: CaDay; patch: (e: CaDay, p: Partial<CaDay>) => void }) {
  const [note, setNote] = useState(e.note);
  useEffect(() => setNote(e.note), [e.note]);
  return (
    <div className="cd-ctrl">
      <div className="cd-step" role="group" aria-label="Số ca">
        <button type="button" onClick={() => e.so_ca > 1 && patch(e, { so_ca: e.so_ca - 1 })} disabled={e.so_ca <= 1} aria-label="Bớt một ca">−</button>
        <span><b>{e.so_ca}</b> ca</span>
        <button type="button" onClick={() => e.so_ca < 20 && patch(e, { so_ca: e.so_ca + 1 })} aria-label="Thêm một ca">+</button>
      </div>
      <div className="cd-buoi" role="radiogroup" aria-label="Buổi">
        {BUOI.map(b => <button key={b.key} type="button" role="radio" aria-checked={e.buoi === b.key} className={e.buoi === b.key ? 'on' : ''} onClick={() => patch(e, { buoi: e.buoi === b.key ? '' : b.key })}>{b.label}</button>)}
      </div>
      <input className="in cd-note" value={note} maxLength={300} placeholder="Ghi chú (dạy thay, học bù…)" aria-label="Ghi chú"
        onChange={x => setNote(x.target.value)} onBlur={() => note.trim() !== e.note && patch(e, { note: note.trim() })}
        onKeyDown={x => { if (x.key === 'Enter') (x.target as HTMLInputElement).blur(); }} />
      {e.don_gia > 0 && <span className="cd-money">{money(e.so_ca * e.don_gia)}</span>}
    </div>
  );
}

function MonthCal({ date, setDate, entries }: { date: string; setDate: (d: string) => void; entries: CaDay[] }) {
  const ym = monthOf(date);
  const { from, to } = monthRange(ym);
  const first = parseDay(from), last = parseDay(to).getDate();
  const lead = (first.getDay() + 6) % 7; // tuần bắt đầu thứ 2
  const ca = new Map<string, number>();
  entries.forEach(e => ca.set(e.ngay, (ca.get(e.ngay) || 0) + e.so_ca));
  const cells = [...Array(lead).fill(null), ...Array.from({ length: last }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)];
  const t = today();
  return (
    <section className="card cd-cal">
      <div className="cd-cal-h">
        <button className="icon-btn" onClick={() => setDate(`${addMonths(ym, -1)}-01`)} aria-label="Tháng trước"><Icon name="prev" size={16} /></button>
        <b>{monthLabel(ym)}</b>
        <button className="icon-btn" onClick={() => setDate(`${addMonths(ym, 1)}-01`)} aria-label="Tháng sau"><Icon name="next" size={16} /></button>
        <span className="muted small">{ca.size} ngày có dạy · {[...ca.values()].reduce((a, b) => a + b, 0)} ca</span>
      </div>
      <div className="cd-grid" role="grid">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => <span key={d} className="cd-wd">{d}</span>)}
        {cells.map((d, i) => d === null ? <span key={'x' + i} /> : (
          <button key={d} className={'cd-cell' + (d === date ? ' sel' : '') + (d === t ? ' today' : '') + (ca.get(d) ? ' has' : '')} onClick={() => setDate(d)}
            aria-label={`${dayLabel(d)}${ca.get(d) ? `, ${ca.get(d)} ca` : ''}`}>
            <span>{Number(d.slice(8))}</span>{ca.get(d) ? <i>{ca.get(d)}</i> : null}
          </button>
        ))}
      </div>
    </section>
  );
}

/* ========== Quản lý lớp của tôi ========== */
type Draft = { name: string; don_gia: string; buoi: Buoi; note: string };
const blank: Draft = { name: '', don_gia: '', buoi: '', note: '' };

function ClassManager({ loai, classes, api }: { loai: Loai; classes: DayLop[]; api: Api }) {
  const mine = classes.filter(c => c.loai === loai);
  const catalog = useClassNames();
  const [edit, setEdit] = useState<number | 'new' | null>(null);
  const [d, setD] = useState<Draft>(blank);
  const [busy, setBusy] = useState(false);
  const lastPrice = mine.at(-1)?.don_gia || 0;
  const suggestions = loai === 'chinh' ? catalog.filter(n => !mine.some(c => fold(c.name) === fold(n))) : [];

  const open = (c?: DayLop) => {
    setEdit(c ? c.id : 'new');
    setD(c ? { name: c.name, don_gia: c.don_gia ? num(c.don_gia) : '', buoi: c.buoi, note: c.note } : { ...blank, don_gia: lastPrice ? num(lastPrice) : '' });
  };
  const save = async () => {
    const name = d.name.trim();
    if (!name) return api.fail('Hãy nhập tên lớp.');
    if (mine.some(c => c.id !== edit && fold(c.name) === fold(name))) return api.fail(`Lớp “${name}” đã có trong sheet này.`);
    const row = { name: name.slice(0, 80), don_gia: parseMoney(d.don_gia), buoi: d.buoi, note: d.note.trim().slice(0, 200) };
    setBusy(true);
    const { error } = edit === 'new'
      ? await sb.from('day_lop').insert({ ...row, owner_id: api.uid, loai, active: true, sort_order: (mine.at(-1)?.sort_order ?? 0) + 1 })
      : await sb.from('day_lop').update(row).eq('id', edit!);
    setBusy(false);
    if (error) return api.fail('Không lưu được: ' + error.message);
    api.say(edit === 'new' ? `Đã thêm lớp ${name}` : 'Đã lưu lớp'); setEdit(null); await api.reloadClasses();
  };
  const quickAdd = async (name: string) => {
    const { error } = await sb.from('day_lop').insert({ name, owner_id: api.uid, loai, active: true, don_gia: lastPrice, buoi: '', note: '', sort_order: (mine.at(-1)?.sort_order ?? 0) + 1 });
    if (error) return api.fail('Không thêm được: ' + error.message);
    api.say(`Đã thêm lớp ${name}`); await api.reloadClasses();
  };
  const toggle = async (c: DayLop) => {
    const { error } = await sb.from('day_lop').update({ active: !c.active }).eq('id', c.id);
    if (error) return api.fail(error.message);
    api.say(c.active ? `Đã ẩn ${c.name}` : `Đã hiện ${c.name}`); await api.reloadClasses();
  };
  const del = async (c: DayLop) => {
    if (!confirm(`Xóa lớp “${c.name}”? Các ca đã tích vẫn giữ trong báo cáo (theo tên lớp lúc tích).`)) return;
    const { error } = await sb.from('day_lop').delete().eq('id', c.id);
    if (error) return api.fail(error.message);
    api.say(`Đã xóa ${c.name}`); await api.reloadClasses();
  };
  const move = async (c: DayLop, dir: -1 | 1) => {
    const i = mine.findIndex(x => x.id === c.id), j = i + dir; if (j < 0 || j >= mine.length) return;
    const a = [...mine]; [a[i], a[j]] = [a[j], a[i]];
    await Promise.all(a.map((x, n) => (x.sort_order === n + 1 ? null : sb.from('day_lop').update({ sort_order: n + 1 }).eq('id', x.id))).filter(Boolean));
    await api.reloadClasses();
  };

  const form = (
    <div className="dm-form cd-form" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); save(); } if (e.key === 'Escape') setEdit(null); }}>
      <label className="f">Tên lớp<input className="in" autoFocus value={d.name} maxLength={80} onChange={e => setD({ ...d, name: e.target.value })} placeholder={loai === 'chinh' ? '8A1' : 'Lớp kèm nhà bạn An'} list={loai === 'chinh' && catalog.length ? 'cd-catalog' : undefined} /></label>
      {loai === 'chinh' && <datalist id="cd-catalog">{catalog.map(n => <option key={n} value={n} />)}</datalist>}
      <label className="f">Đơn giá / ca<input className="in" inputMode="numeric" value={d.don_gia} onChange={e => setD({ ...d, don_gia: e.target.value })} onBlur={() => setD(x => ({ ...x, don_gia: x.don_gia ? num(parseMoney(x.don_gia)) : '' }))} placeholder="150.000 hoặc 150k" /></label>
      <label className="f">Buổi hay dạy<select className="in" value={d.buoi} onChange={e => setD({ ...d, buoi: e.target.value as Buoi })}><option value="">—</option>{BUOI.map(b => <option key={b.key} value={b.key}>{b.label}</option>)}</select></label>
      <label className="f dm-note">Ghi chú<input className="in" value={d.note} maxLength={200} onChange={e => setD({ ...d, note: e.target.value })} placeholder="Địa chỉ, lịch học…" /></label>
      <div className="row dm-form-acts">
        <button className="btn small" onClick={save} disabled={busy}><Icon name="check" size={15} />{edit === 'new' ? 'Thêm lớp' : 'Lưu'}</button>
        <button className="btn ghost small" onClick={() => setEdit(null)}>Hủy</button>
      </div>
    </div>
  );

  return (
    <div className="stack cd-mgr">
      {suggestions.length > 0 && (
        <div className="cd-suggest">
          <span className="muted small">Lấy nhanh từ Danh mục lớp học:</span>
          {suggestions.slice(0, 24).map(n => <button key={n} className="chip-btn" onClick={() => quickAdd(n)}><Icon name="plus" size={12} /> {n}</button>)}
        </div>
      )}
      {edit === 'new' ? form : <button className="btn ghost small" style={{ justifySelf: 'start' }} onClick={() => open()}><Icon name="plus" size={15} />Thêm lớp {loai === 'them' ? 'dạy thêm' : ''}</button>}
      {mine.length > 0 && (
        <div className="dm-tablewrap">
          <table className="t dm-table">
            <thead><tr><th>Lớp</th><th>Đơn giá / ca</th><th>Buổi</th><th>Ghi chú</th><th aria-label="Thao tác" /></tr></thead>
            <tbody>
              {mine.map(c => edit === c.id ? <tr key={c.id} className="dm-edit"><td colSpan={5}>{form}</td></tr> : (
                <tr key={c.id} className={c.active ? '' : 'dm-off'}>
                  <td><b>{c.name}</b>{!c.active && <span className="chip warn" style={{ marginLeft: 6 }}>Đã ẩn</span>}</td>
                  <td>{c.don_gia ? money(c.don_gia) : <span className="muted">—</span>}</td>
                  <td>{buoiLabel(c.buoi) || <span className="muted">—</span>}</td>
                  <td className="dm-notecell">{c.note || <span className="muted">—</span>}</td>
                  <td><div className="row dm-acts">
                    <button className="icon-btn" onClick={() => move(c, -1)} disabled={mine[0].id === c.id} aria-label={`Đưa ${c.name} lên`}><Icon name="up" size={15} /></button>
                    <button className="icon-btn" onClick={() => move(c, 1)} disabled={mine.at(-1)!.id === c.id} aria-label={`Đưa ${c.name} xuống`}><Icon name="down" size={15} /></button>
                    <button className="icon-btn" onClick={() => open(c)} aria-label={`Sửa ${c.name}`}><Icon name="edit" size={15} /></button>
                    <button className="icon-btn" onClick={() => toggle(c)} aria-label={c.active ? `Ẩn ${c.name}` : `Hiện ${c.name}`} title={c.active ? 'Ẩn (lớp đã nghỉ)' : 'Hiện lại'}><Icon name={c.active ? 'eyeoff' : 'eye'} size={15} /></button>
                    <button className="icon-btn" onClick={() => del(c)} aria-label={`Xóa ${c.name}`}><Icon name="trash" size={15} /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small" style={{ margin: 0 }}>Đổi đơn giá chỉ áp cho ca tích từ giờ; ca cũ giữ giá lúc tích (trong Báo cáo có nút áp giá mới cho cả tháng).</p>
    </div>
  );
}

/* ========== Báo cáo tháng ========== */
function Report({ month, setMonth, classes, entries, api, open }: {
  month: string; setMonth: (m: string) => void; classes: DayLop[]; entries: CaDay[]; api: Api; open: (l: Loai, d: string) => void;
}) {
  const [loai, setLoai] = useState<'' | Loai>('');
  const rows = useMemo(() => entries.filter(e => !loai || e.loai === loai).sort((a, b) => a.ngay.localeCompare(b.ngay) || a.loai.localeCompare(b.loai) || a.ten_lop.localeCompare(b.ten_lop, 'vi')), [entries, loai]);
  const sum = (l?: Loai) => entries.filter(e => !l || e.loai === l).reduce((a, e) => ({ ca: a.ca + e.so_ca, tien: a.tien + e.so_ca * e.don_gia, buoi: a.buoi + 1 }), { ca: 0, tien: 0, buoi: 0 });
  const S = { chinh: sum('chinh'), them: sum('them'), all: sum() };
  const days = new Set(rows.map(e => e.ngay)).size;

  // gom theo lớp
  const groups = new Map<string, { loai: Loai; ten: string; buoi: number; ca: number; tien: number; gia: Set<number>; ngay: string[] }>();
  rows.forEach(e => {
    const k = `${e.loai}|${e.lop_id ?? 'x'}|${fold(e.ten_lop)}`;
    const g = groups.get(k) || { loai: e.loai, ten: e.ten_lop, buoi: 0, ca: 0, tien: 0, gia: new Set<number>(), ngay: [] };
    g.buoi++; g.ca += e.so_ca; g.tien += e.so_ca * e.don_gia; g.gia.add(e.don_gia); g.ngay.push(shortDay(e.ngay).slice(0, 2) + (e.so_ca > 1 ? `(${e.so_ca})` : ''));
    groups.set(k, g);
  });
  const byClass = [...groups.values()].sort((a, b) => a.loai.localeCompare(b.loai) || a.ten.localeCompare(b.ten, 'vi'));

  // ca có giá khác giá hiện tại của lớp
  const stale = entries.filter(e => { const c = classes.find(x => x.id === e.lop_id); return c && c.don_gia !== e.don_gia; });
  const applyPrices = async () => {
    if (!confirm(`Áp đơn giá hiện tại của lớp cho ${stale.length} ca trong ${monthLabel(month).toLowerCase()}?`)) return;
    const res = await Promise.all(stale.map(e => sb.from('ca_day').update({ don_gia: classes.find(x => x.id === e.lop_id)!.don_gia }).eq('id', e.id)));
    const bad = res.find(r => r.error);
    if (bad?.error) api.fail(bad.error.message); else api.say('Đã áp đơn giá mới');
    api.reloadEntries();
  };

  const csv = () => {
    const esc = (v: unknown) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [
      [`Báo cáo ca dạy ${monthLabel(month)}`], [],
      ['Tổng hợp theo lớp'], ['Loại', 'Lớp', 'Số buổi', 'Số ca', 'Đơn giá', 'Thành tiền', 'Các ngày'],
      ...byClass.map(g => [LOAI_LABEL[g.loai], g.ten, g.buoi, g.ca, g.gia.size === 1 ? [...g.gia][0] : 'nhiều mức', g.tien, g.ngay.join(' '),]),
      ['', 'Tổng', rows.length, rows.reduce((n, e) => n + e.so_ca, 0), '', rows.reduce((n, e) => n + e.so_ca * e.don_gia, 0), ''],
      [], ['Chi tiết theo ngày'], ['Ngày', 'Thứ', 'Loại', 'Lớp', 'Buổi', 'Số ca', 'Đơn giá', 'Thành tiền', 'Ghi chú'],
      ...rows.map(e => [shortDay(e.ngay) + '/' + e.ngay.slice(0, 4), THU[parseDay(e.ngay).getDay()], LOAI_LABEL[e.loai], e.ten_lop, buoiLabel(e.buoi), e.so_ca, e.don_gia, e.so_ca * e.don_gia, e.note]),
    ];
    const blob = new Blob(['﻿' + lines.map(l => l.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `bao-cao-ca-day-${month}${loai ? '-' + loai : ''}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="stack cd-report">
      <div className="cd-rep-bar no-print">
        <div className="row">
          <button className="icon-btn" onClick={() => setMonth(addMonths(month, -1))} aria-label="Tháng trước"><Icon name="prev" size={18} /></button>
          <label className="cd-date"><span>{monthLabel(month)}</span><input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} aria-label="Chọn tháng" /></label>
          <button className="icon-btn" onClick={() => setMonth(addMonths(month, 1))} aria-label="Tháng sau"><Icon name="next" size={18} /></button>
        </div>
        <div className="kt-kinds" role="radiogroup" aria-label="Loại ca">
          {([['', 'Tất cả'], ['chinh', 'Ca chính'], ['them', 'Ca dạy thêm']] as const).map(([k, l]) => <button key={k} role="radio" aria-checked={loai === k} className={loai === k ? 'on' : ''} onClick={() => setLoai(k)}>{l}</button>)}
        </div>
        <div className="row" style={{ marginLeft: 'auto' }}>
          {stale.length > 0 && <button className="btn ghost small" onClick={applyPrices} title="Một số ca đang theo giá cũ của lớp"><Icon name="reset" size={15} />Áp giá mới ({stale.length})</button>}
          <button className="btn ghost small" onClick={() => window.print()} disabled={!rows.length}><Icon name="print" size={15} />In</button>
          <button className="btn small" onClick={csv} disabled={!rows.length}><Icon name="print" size={15} />Xuất Excel (CSV)</button>
        </div>
      </div>

      <h2 className="cd-print-title">Báo cáo ca dạy {monthLabel(month).toLowerCase()}{loai ? ` · ${LOAI_LABEL[loai]}` : ''}</h2>
      <div className="kt-stats cd-stats">
        <div><b>{S.chinh.ca}</b><span>Ca chính · {money(S.chinh.tien)}</span></div>
        <div><b>{S.them.ca}</b><span>Ca dạy thêm · {money(S.them.tien)}</span></div>
        <div><b>{S.all.ca}</b><span>Tổng ca · {days} ngày dạy</span></div>
        <div><b>{money(loai ? S[loai].tien : S.all.tien)}</b><span>Tổng tiền{loai ? ` (${LOAI_LABEL[loai].toLowerCase()})` : ''}</span></div>
      </div>

      {!rows.length ? <p className="card muted">Tháng này chưa tích ca nào{loai ? ` ở sheet ${LOAI_LABEL[loai].toLowerCase()}` : ''}.</p> : <>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Theo lớp</h3>
          <div className="dm-tablewrap"><table className="t dm-table cd-table">
            <thead><tr><th>Loại</th><th>Lớp</th><th className="n">Số buổi</th><th className="n">Số ca</th><th className="n">Đơn giá</th><th className="n">Thành tiền</th><th>Các ngày</th></tr></thead>
            <tbody>
              {byClass.map((g, i) => (
                <tr key={i}>
                  <td><span className={'chip ' + (g.loai === 'chinh' ? 'ok' : 'warn')}>{g.loai === 'chinh' ? 'Chính' : 'Thêm'}</span></td>
                  <td><b>{g.ten}</b></td><td className="n">{g.buoi}</td><td className="n"><b>{g.ca}</b></td>
                  <td className="n">{g.gia.size === 1 ? money([...g.gia][0]) : 'nhiều mức'}</td><td className="n"><b>{money(g.tien)}</b></td>
                  <td className="cd-days">{g.ngay.join(', ')}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td /><td><b>Tổng</b></td><td className="n">{rows.length}</td><td className="n"><b>{rows.reduce((n, e) => n + e.so_ca, 0)}</b></td><td /><td className="n"><b>{money(rows.reduce((n, e) => n + e.so_ca * e.don_gia, 0))}</b></td><td /></tr></tfoot>
          </table></div>
        </section>

        <section className="card">
          <h3 style={{ marginTop: 0 }}>Chi tiết theo ngày</h3>
          <div className="dm-tablewrap"><table className="t dm-table cd-table">
            <thead><tr><th>Ngày</th><th>Lớp</th><th>Loại</th><th>Buổi</th><th className="n">Số ca</th><th className="n">Thành tiền</th><th>Ghi chú</th></tr></thead>
            <tbody>
              {rows.map((e, i) => {
                const newDay = i === 0 || rows[i - 1].ngay !== e.ngay;
                return (
                  <tr key={e.id} className={newDay ? 'cd-newday' : ''}>
                    <td>{newDay && <button className="cd-daylink no-print-style" onClick={() => open(e.loai, e.ngay)} title="Mở ngày này để sửa">{THU_NGAN[parseDay(e.ngay).getDay()]} {shortDay(e.ngay)}</button>}</td>
                    <td><b>{e.ten_lop}</b></td><td>{e.loai === 'chinh' ? 'Chính' : 'Thêm'}</td><td>{buoiLabel(e.buoi) || '—'}</td>
                    <td className="n">{e.so_ca}</td><td className="n">{money(e.so_ca * e.don_gia)}</td><td className="dm-notecell">{e.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        </section>
      </>}
      <p className="muted small no-print" style={{ margin: 0 }}>Bấm vào ngày trong bảng chi tiết để mở lại ngày đó và sửa. Báo cáo lấy ngày tích ca, không phụ thuộc lúc bấm.</p>
    </div>
  );
}

