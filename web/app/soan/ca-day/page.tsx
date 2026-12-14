'use client';
import { PageHead } from '@/components/PageHead';
import { useEffect, useMemo, useRef, useState } from 'react';
import { sb, must } from '@/lib/supabase';
import { fold } from '@/lib/util';
import {
  BUOI, LOAIS, LOAI_ICON, LOAI_LABEL, LOAI_SHORT, LOAI_SUB, loaiOrder, THU, THU_NGAN, addDays, addMonths, buoiLabel, dayLabel, money, monthLabel, monthOf, monthRange,
  num, parseDay, parseMoney, shortDay, today, type Buoi, type CaDay, type DayLop, type Loai,
  EXTRA, HT, THU_TKB, THU_TKB_NGAN, htLabel, htOf, kyOf, thuOf, type HinhThuc, type TkbKy, type TkbLich,
} from '@/lib/caday';
import { useClassNames } from '@/lib/danhmuc';
import { TKB_GUIDE, makeTkbXlsx, parseFirst, readText, readXlsx, tkbGrid, type ParseResult } from '@/lib/tkb-import';
import { useMe } from '@/components/Auth';
import { Loading, Msg } from '@/components/ui';
import { Icon } from '@/components/Icon';

type Tab = Loai | 'tkb' | 'bao-cao';
const TABS: { key: Tab; label: string; sub: string; icon: string }[] = [
  ...LOAIS.map(l => ({ key: l as Tab, label: LOAI_LABEL[l], sub: LOAI_SUB[l], icon: LOAI_ICON[l] })),
  { key: 'tkb', label: 'Thời khóa biểu', sub: 'lịch dạy trong tuần theo kỳ', icon: 'calendar' },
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
  const [kys, setKys] = useState<TkbKy[] | null>(null);
  const [lich, setLich] = useState<TkbLich[]>([]);
  const [tkbErr, setTkbErr] = useState('');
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
  const loadTkb = async () => {
    const [a, b] = await Promise.all([
      sb.from('tkb_ky').select('*').eq('owner_id', uid).order('tu_ngay'),
      sb.from('tkb_lich').select('*').eq('owner_id', uid),
    ]);
    if (a.error || b.error) { setTkbErr((a.error || b.error)!.message); setKys([]); setLich([]); return; }
    setTkbErr(''); setKys(a.data as TkbKy[]); setLich(b.data as TkbLich[]);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (uid) { loadClasses(); loadTkb(); } }, [uid]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (uid) { setEntries(null); loadEntries(month); } }, [uid, month]);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(''), toast.startsWith('!') ? 5000 : 1800); return () => clearTimeout(h); }, [toast]);

  if (!me) return <main className="wrap page"><Loading /></main>;
  if (err) return (
    <main className="wrap page stack"><PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Ca dạy' }]} title="Ca dạy" icon="calendar" />
      <Msg text={/day_lop|ca_day/.test(err) ? 'Chưa có bảng Ca dạy trên Supabase — cần chạy file supabase/019_ca_day.sql.' : err} kind="err" />
    </main>
  );

  const api = {
    uid, say: setToast, fail: (m: string) => setToast('!' + (/loai_check/.test(m) ? BO_TRO_MISSING : m)),
    setEntries, reloadEntries: () => loadEntries(month), reloadClasses: loadClasses,
    kys: kys || [], lich, setLich, reloadTkb: loadTkb, tkbErr,
  };

  return (
    <main className="wrap page stack cd-page">
      <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Ca dạy' }]} title="Ca dạy" icon="calendar" tone="#e0730b"
        right={<span className="ph-right"><Icon name="clock" size={15} />Hôm nay: <b>{dayLabel(today())}</b></span>}
        tabs={TABS.map(t => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={`t-${t.key}` + (tab === t.key ? ' on' : '')} onClick={() => setTab(t.key)} title={t.sub}>
            <Icon name={t.icon} size={17} />{t.label}
          </button>
        ))} />
      {!classes || !entries || !kys ? <Loading /> : tab === 'bao-cao'
        ? <Report month={repMonth} setMonth={setRepMonth} classes={classes} entries={entries} api={api}
            open={(l, d) => { setDate(d); setTab(l); }} goTkb={() => setTab('tkb')} />
        : tab === 'tkb' ? <Tkb classes={classes} api={api} goSheet={() => setTab('chinh')} />
        : <Sheet key={tab} loai={tab} date={date} setDate={setDate} classes={classes} entries={entries} api={api} />}
      {toast && <div className={'cd-toast' + (toast.startsWith('!') ? ' err' : '')} role="status">{toast.replace(/^!/, '')}</div>}
    </main>
  );
}

type Api = {
  uid: string; say: (s: string) => void; fail: (s: string) => void;
  setEntries: React.Dispatch<React.SetStateAction<CaDay[] | null>>; reloadEntries: () => void; reloadClasses: () => Promise<void>;
  kys: TkbKy[]; lich: TkbLich[]; setLich: React.Dispatch<React.SetStateAction<TkbLich[]>>; reloadTkb: () => Promise<void>; tkbErr: string;
};
const BO_TRO_MISSING = 'Chưa bật sheet Dạy bổ trợ trên Supabase — cần chạy file supabase/021_day_bo_tro.sql.';
const TKB_MISSING = 'Chưa có bảng Thời khóa biểu trên Supabase — cần chạy file supabase/020_tkb.sql.';

/* ========== Sheet: tích lớp đã dạy trong ngày ========== */
function Sheet({ loai, date, setDate, classes, entries, api }: { loai: Loai; date: string; setDate: (d: string) => void; classes: DayLop[]; entries: CaDay[]; api: Api }) {
  const mine = classes.filter(c => c.loai === loai);
  const active = mine.filter(c => c.active);
  const dayRows = entries.filter(e => e.loai === loai && e.ngay === date);
  const lichRows = dayRows.filter(e => htOf(e) === 'lich');
  const extraRows = dayRows.filter(e => htOf(e) !== 'lich');
  const byLop = new Map(lichRows.filter(e => e.lop_id).map(e => [e.lop_id!, e]));
  const orphan = lichRows.filter(e => !e.lop_id || !active.some(c => c.id === e.lop_id));
  // thời khóa biểu của ngày đang xem
  const ky = kyOf(date, api.kys);
  const thu = thuOf(date);
  const sched = new Map(ky ? api.lich.filter(l => l.ky_id === ky.id && l.thu === thu).map(l => [l.lop_id, l]) : []);
  const inTkb = active.filter(c => sched.has(c.id));
  const others = active.filter(c => !sched.has(c.id));
  const missing = inTkb.filter(c => !byLop.has(c.id));
  const [manage, setManage] = useState(false);
  const [addReq, setAddReq] = useState(0);
  useEffect(() => { if (!mine.length) setManage(true); }, [mine.length]);
  const dayCa = dayRows.reduce((n, e) => n + e.so_ca, 0);
  const monthCa = entries.filter(e => e.loai === loai).reduce((n, e) => n + e.so_ca, 0);

  const rowFor = (c: DayLop) => {
    const l = sched.get(c.id);
    return { owner_id: api.uid, lop_id: c.id, ngay: date, loai, ten_lop: c.name, so_ca: l?.so_ca || 1, buoi: l?.buoi || c.buoi, don_gia: c.don_gia, note: '', hinh_thuc: 'lich' as HinhThuc };
  };
  const tick = async (c: DayLop) => {
    const { data, error } = await sb.from('ca_day').insert(rowFor(c)).select().single();
    if (error) { api.fail('Không lưu được: ' + error.message); api.reloadEntries(); return; }
    api.setEntries(es => [...(es || []), data as CaDay]); api.say(`✓ ${c.name} · ${shortDay(date)}`);
  };
  const tickAll = async () => {
    const { data, error } = await sb.from('ca_day').insert(missing.map(rowFor)).select();
    if (error) { api.fail('Không lưu được: ' + error.message); api.reloadEntries(); return; }
    api.setEntries(es => [...(es || []), ...(data as CaDay[])]); api.say(`✓ Đã tích ${missing.length} lớp theo TKB`);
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
    <div className={'cd-sheet s-' + loai}>
      <section className="card cd-day cd-block">
        <div className="cd-bh">
          <i className="cd-bh-ico"><Icon name={LOAI_ICON[loai]} size={20} /></i>
          <div><h3>Lớp đã dạy trong ngày</h3><small>{LOAI_LABEL[loai]} {LOAI_SUB[loai]} · bấm vào lớp để tích</small></div>
          <button className="btn small cd-add" onClick={() => { setManage(true); setAddReq(n => n + 1); setTimeout(() => document.querySelector('.cd-manage')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }}><Icon name="plus" size={15} />Thêm lớp{loai === 'them' ? ' dạy thêm' : loai === 'bo_tro' ? ' bổ trợ' : ''}</button>
          <span className="cd-bh-pill"><b>{dayCa}</b> ca</span>
        </div>
        <div className="cd-datebar">
          <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Ngày trước"><Icon name="prev" size={18} /></button>
          <label className="cd-date">
            <span>{dayLabel(date)}</span>
            <input type="date" value={date} onChange={e => e.target.value && setDate(e.target.value)} aria-label="Chọn ngày" />
          </label>
          <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Ngày sau"><Icon name="next" size={18} /></button>
          {date !== today() && <button className="btn ghost small" onClick={() => setDate(today())}>Hôm nay</button>}
        </div>

        {!active.length ? (
          <div className="cd-empty">
            <i className="cd-bh-ico"><Icon name="users" size={20} /></i>
            <p>Chưa có lớp nào trong sheet <b>{LOAI_LABEL[loai].toLowerCase()}</b>. Bấm <b>Thêm lớp</b> ở trên để bắt đầu tích ca mỗi ngày.</p>
          </div>
        ) : <>
          {ky && (
            <div className="cd-tkbbar">
              <span><Icon name="calendar" size={15} />TKB <b>{ky.ten}</b> · {THU_TKB[thu]}: {inTkb.length ? <><b>{inTkb.length}</b> lớp</> : 'không có lớp'}</span>
              {missing.length > 0 && <button className="btn small cd-tickall" onClick={tickAll}><Icon name="check" size={15} />Tích đủ theo TKB ({missing.length})</button>}
            </div>
          )}
          {inTkb.length > 0 && <ClassList list={inTkb} byLop={byLop} sched={sched} tick={tick} untick={untick} patch={patch} />}
          {others.length > 0 && <>
            {inTkb.length > 0 && <p className="cd-sub">Lớp khác <span className="muted">(không có trong TKB {THU_TKB[thu].toLowerCase()})</span></p>}
            <ClassList list={others} byLop={byLop} sched={sched} tick={tick} untick={untick} patch={patch} />
          </>}
        </>}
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
        {loai === 'chinh' && <Extras date={date} rows={extraRows} classes={active} api={api} patch={patch} untick={untick} />}
      </section>

      <aside className="cd-side">
        <section className="card cd-block cd-msum">
          <div className="cd-bh">
            <i className="cd-bh-ico"><Icon name="coins" size={20} /></i>
            <div><h3>{monthLabel(monthOf(date))}</h3><small>{LOAI_LABEL[loai]}</small></div>
          </div>
          <div className="cd-msum-grid">
            <div><b>{monthCa}</b><span>ca đã dạy</span></div>
            <div><b>{new Set(entries.filter(e => e.loai === loai).map(e => e.ngay)).size}</b><span>ngày có dạy</span></div>
            <div className="wide"><b>{money(entries.filter(e => e.loai === loai).reduce((n, e) => n + e.so_ca * e.don_gia, 0))}</b><span>thành tiền tạm tính</span></div>
          </div>
        </section>
        <MonthCal date={date} setDate={setDate} entries={entries.filter(e => e.loai === loai)} />
      </aside>

      <section className="card cd-manage cd-block">
        <div className={'cd-bh cd-manage-h' + (manage ? ' open' : '')}>
          <button className="cd-manage-tog" onClick={() => setManage(v => !v)} aria-expanded={manage}>
            <i className="cd-bh-ico"><Icon name="users" size={20} /></i>
            <div><h3>Lớp của tôi · {LOAI_LABEL[loai]} <span className="muted">({mine.length})</span></h3><small>Danh sách lớp, đơn giá mỗi ca, buổi hay dạy</small></div>
          </button>
          <button className="cd-bh-tog" onClick={() => setManage(v => !v)} aria-label={manage ? 'Thu gọn' : 'Mở rộng'}><Icon name={manage ? 'up' : 'down'} size={18} /></button>
        </div>
        {manage && <ClassManager loai={loai} classes={classes} api={api} addReq={addReq} />}
      </section>
    </div>
  );
}

function ClassList({ list, byLop, sched, tick, untick, patch }: {
  list: DayLop[]; byLop: Map<number, CaDay>; sched: Map<number, TkbLich>;
  tick: (c: DayLop) => void; untick: (e: CaDay) => void; patch: (e: CaDay, p: Partial<CaDay>) => void;
}) {
  return (
    <ul className="cd-classes">
      {list.map(c => {
        const e = byLop.get(c.id), l = sched.get(c.id);
        return (
          <li key={c.id} className={'cd-class' + (e ? ' on' : '') + (l ? ' tkb' : '')}>
            <label className="cd-tick">
              <input type="checkbox" checked={!!e} onChange={() => (e ? untick(e) : tick(c))} aria-label={`Đã dạy ${c.name}`} />
              <span className="cd-box" aria-hidden="true">{e ? '✓' : ''}</span>
              <span className="cd-name">{c.name}{l && <em className="cd-tkbtag">TKB{l.so_ca > 1 ? ` · ${l.so_ca} ca` : ''}</em>}
                <small>{[buoiLabel(l?.buoi || c.buoi), c.don_gia ? money(c.don_gia) + '/ca' : '', c.note].filter(Boolean).join(' · ')}</small></span>
            </label>
            {e && <EntryControls e={e} patch={patch} />}
          </li>
        );
      })}
    </ul>
  );
}

/* Ca bổ sung ở trung tâm: tăng cường, dạy thay giáo viên khác, đổi lịch */
function Extras({ date, rows, classes, api, patch, untick }: {
  date: string; rows: CaDay[]; classes: DayLop[]; api: Api; patch: (e: CaDay, p: Partial<CaDay>) => void; untick: (e: CaDay) => void;
}) {
  const catalog = useClassNames();
  const [open, setOpen] = useState(false);
  const [ht, setHt] = useState<HinhThuc>('tang_cuong');
  const [name, setName] = useState('');
  const [gia, setGia] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const match = classes.find(c => fold(c.name) === fold(name.trim()));
  useEffect(() => { if (match) setGia(match.don_gia ? num(match.don_gia) : ''); }, [match?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = [...new Set([...classes.map(c => c.name), ...catalog])];
  const add = async () => {
    const ten = name.trim();
    if (!ten) return api.fail('Hãy nhập tên lớp.');
    if (rows.some(e => e.hinh_thuc === ht && fold(e.ten_lop) === fold(ten))) return api.fail(`${htLabel(ht)} ${ten} đã có trong ngày này.`);
    const row = { owner_id: api.uid, lop_id: match?.id ?? null, ngay: date, loai: 'chinh' as Loai, ten_lop: (match?.name || ten).slice(0, 80), so_ca: 1,
      buoi: match?.buoi || '' as Buoi, don_gia: gia ? parseMoney(gia) : match?.don_gia || classes.at(-1)?.don_gia || 0, note: note.trim().slice(0, 300), hinh_thuc: ht };
    setBusy(true);
    const { data, error } = await sb.from('ca_day').insert(row).select().single();
    setBusy(false);
    if (error) return api.fail('Không lưu được: ' + error.message);
    api.setEntries(es => [...(es || []), data as CaDay]); api.say(`✓ ${htLabel(ht)} ${row.ten_lop}`);
    setName(''); setNote(''); setOpen(false);
  };
  return (
    <div className="cd-extra">
      <div className="cd-extra-h">
        <p className="cd-sub" style={{ margin: 0 }}>Ca bổ sung <span className="muted">· tăng cường, dạy thay, đổi lịch</span></p>
        {!open && <button className="btn ghost small cd-extra-add" onClick={() => setOpen(true)}><Icon name="plus" size={15} />Thêm ca bổ sung</button>}
      </div>
      {rows.length > 0 && (
        <ul className="cd-classes">
          {rows.map(e => (
            <li key={e.id} className={'cd-class on x-' + htOf(e)}>
              <label className="cd-tick">
                <input type="checkbox" checked onChange={() => untick(e)} aria-label={`Bỏ ${htLabel(htOf(e))} ${e.ten_lop}`} />
                <span className="cd-box" aria-hidden="true">✓</span>
                <span className="cd-name">{e.ten_lop}<em className={'cd-httag h-' + htOf(e)}>{htLabel(htOf(e))}</em>
                  <small>{e.don_gia ? money(e.don_gia) + '/ca' : ''}</small></span>
              </label>
              <EntryControls e={e} patch={patch} />
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="dm-form cd-form cd-xform" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); add(); } if (e.key === 'Escape') setOpen(false); }}>
          <div className="f cd-htpick" role="radiogroup" aria-label="Loại ca bổ sung">Loại ca
            <div className="kt-kinds">{EXTRA.map(h => <button key={h.key} type="button" role="radio" aria-checked={ht === h.key} className={ht === h.key ? 'on' : ''} onClick={() => setHt(h.key)}>{h.label}</button>)}</div>
          </div>
          <label className="f">Lớp<input className="in" autoFocus value={name} maxLength={80} list="cd-xnames" onChange={e => setName(e.target.value)} placeholder={ht === 'day_thay' ? 'Lớp của giáo viên khác' : '8A1'} /></label>
          <datalist id="cd-xnames">{names.map(n => <option key={n} value={n} />)}</datalist>
          <label className="f">Đơn giá / ca<input className="in" inputMode="numeric" value={gia} onChange={e => setGia(e.target.value)} onBlur={() => setGia(x => (x ? num(parseMoney(x)) : ''))} placeholder="150k" /></label>
          <label className="f dm-note">Ghi chú<input className="in" value={note} maxLength={300} onChange={e => setNote(e.target.value)} placeholder={ht === 'day_thay' ? 'Dạy thay cô Lan' : ht === 'doi_lich' ? 'Chuyển từ thứ 3' : 'Ôn thi giữa kỳ'} /></label>
          <div className="row dm-form-acts">
            <button className="btn small" onClick={add} disabled={busy}><Icon name="check" size={15} />Thêm ca</button>
            <button className="btn ghost small" onClick={() => setOpen(false)}>Hủy</button>
          </div>
        </div>
      )}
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
    <section className="card cd-cal cd-block">
      <div className="cd-bh">
        <i className="cd-bh-ico"><Icon name="calendar" size={20} /></i>
        <div><h3>Lịch dạy</h3><small>{monthLabel(ym)}</small></div>
        <button className="icon-btn" onClick={() => setDate(`${addMonths(ym, -1)}-01`)} aria-label="Tháng trước"><Icon name="prev" size={16} /></button>
        <button className="icon-btn" onClick={() => setDate(`${addMonths(ym, 1)}-01`)} aria-label="Tháng sau"><Icon name="next" size={16} /></button>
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
      <div className="cd-legend"><span><i className="l-has" />Có dạy (số = số ca)</span><span><i className="l-today" />Hôm nay</span><span><i className="l-sel" />Đang xem</span></div>
    </section>
  );
}

/* ========== Quản lý lớp của tôi ========== */
type Draft = { name: string; don_gia: string; buoi: Buoi; note: string };
const blank: Draft = { name: '', don_gia: '', buoi: '', note: '' };

function ClassManager({ loai, classes, api, addReq }: { loai: Loai; classes: DayLop[]; api: Api; addReq: number }) {
  const mine = classes.filter(c => c.loai === loai);
  const catalog = useClassNames();
  const [edit, setEdit] = useState<number | 'new' | null>(null);
  const [d, setD] = useState<Draft>(blank);
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (addReq) open(); }, [addReq]);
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
      <label className="f">Tên lớp<input className="in" autoFocus value={d.name} maxLength={80} onChange={e => setD({ ...d, name: e.target.value })} placeholder={loai === 'chinh' ? '8A1' : loai === 'bo_tro' ? 'Bổ trợ 9A2' : 'Lớp kèm nhà bạn An'} list={loai === 'chinh' && catalog.length ? 'cd-catalog' : undefined} /></label>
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
      {edit === 'new' && form}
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
const LOAI_CHIP: Record<Loai, string> = { chinh: 'ok', them: 'warn', bo_tro: 'cd-botro' };
function Report({ month, setMonth, classes, entries, api, open, goTkb }: {
  month: string; setMonth: (m: string) => void; classes: DayLop[]; entries: CaDay[]; api: Api; open: (l: Loai, d: string) => void; goTkb: () => void;
}) {
  const [loai, setLoai] = useState<'' | Loai>('');
  const rows = useMemo(() => entries.filter(e => !loai || e.loai === loai).sort((a, b) => a.ngay.localeCompare(b.ngay) || loaiOrder(a.loai) - loaiOrder(b.loai) || a.ten_lop.localeCompare(b.ten_lop, 'vi')), [entries, loai]);
  const sum = (l?: Loai) => entries.filter(e => !l || e.loai === l).reduce((a, e) => ({ ca: a.ca + e.so_ca, tien: a.tien + e.so_ca * e.don_gia, buoi: a.buoi + 1 }), { ca: 0, tien: 0, buoi: 0 });
  const S = { chinh: sum('chinh'), them: sum('them'), bo_tro: sum('bo_tro'), all: sum() };
  const days = new Set(rows.map(e => e.ngay)).size;

  // gom theo lớp
  const groups = new Map<string, { loai: Loai; ten: string; buoi: number; ca: number; tien: number; gia: Set<number>; ngay: string[]; ht: Map<HinhThuc, number> }>();
  rows.forEach(e => {
    const k = `${e.loai}|${e.lop_id ?? 'x'}|${fold(e.ten_lop)}`;
    const g = groups.get(k) || { loai: e.loai, ten: e.ten_lop, buoi: 0, ca: 0, tien: 0, gia: new Set<number>(), ngay: [] as string[], ht: new Map<HinhThuc, number>() };
    const h = htOf(e), tag = h === 'lich' ? '' : HT.find(x => x.key === h)!.short;
    g.ht.set(h, (g.ht.get(h) || 0) + e.so_ca);
    g.buoi++; g.ca += e.so_ca; g.tien += e.so_ca * e.don_gia; g.gia.add(e.don_gia); g.ngay.push(shortDay(e.ngay).slice(0, 2) + (e.so_ca > 1 ? `(${e.so_ca})` : '') + (tag ? ` ${tag}` : ''));
    groups.set(k, g);
  });
  const byClass = [...groups.values()].sort((a, b) => loaiOrder(a.loai) - loaiOrder(b.loai) || a.ten.localeCompare(b.ten, 'vi'));
  const htStr = (m: Map<HinhThuc, number>) => EXTRA.filter(h => m.get(h.key)).map(h => `${h.label} ${m.get(h.key)}`).join(', ');
  // ca theo hình thức (chỉ ca chính ở trung tâm)
  const htSum = HT.map(h => { const es = entries.filter(e => e.loai === 'chinh' && htOf(e) === h.key); return { ...h, ca: es.reduce((n, e) => n + e.so_ca, 0), tien: es.reduce((n, e) => n + e.so_ca * e.don_gia, 0) }; });

  // ---- điền ca theo thời khóa biểu ----
  const { from, to } = monthRange(month);
  const fillEnd = to < today() ? to : today();
  const plan = useMemo(() => {
    const out: Omit<CaDay, 'id' | 'created_at' | 'updated_at'>[] = [];
    if (!api.kys.length || fillEnd < from) return out;
    for (let d = from; d <= fillEnd; d = addDays(d, 1)) {
      const ky = kyOf(d, api.kys); if (!ky) continue;
      const thu = thuOf(d);
      api.lich.filter(l => l.ky_id === ky.id && l.thu === thu).forEach(l => {
        const c = classes.find(x => x.id === l.lop_id && x.active);
        if (!c || (loai && c.loai !== loai)) return;
        if (entries.some(e => e.lop_id === c.id && e.ngay === d && htOf(e) === 'lich')) return;
        out.push({ owner_id: api.uid, lop_id: c.id, ngay: d, loai: c.loai, ten_lop: c.name, so_ca: l.so_ca, buoi: l.buoi || c.buoi, don_gia: c.don_gia, note: '', hinh_thuc: 'lich' });
      });
    }
    return out;
  }, [api.kys, api.lich, classes, entries, from, fillEnd, loai, api.uid]);
  const kyMonth = [...new Map(monthDays(month).map(d => kyOf(d, api.kys)).filter(Boolean).map(k => [k!.id, k!])).values()];
  const [filling, setFilling] = useState(false);
  const fill = async () => {
    if (!plan.length) return api.say('Tháng này đã đủ ca theo TKB');
    const ca = plan.reduce((n, e) => n + e.so_ca, 0);
    if (!confirm(`Thêm ${plan.length} buổi (${ca} ca) theo thời khóa biểu, từ ${shortDay(from)} đến ${shortDay(fillEnd)}?\n\nNgày đã tích sẵn được giữ nguyên. Ngày nghỉ (lễ, Tết…) bạn bấm ô trong bảng chấm công rồi xóa.`)) return;
    setFilling(true);
    const { data, error } = await sb.from('ca_day').insert(plan).select();
    setFilling(false);
    if (error) { api.fail('Không điền được: ' + error.message); api.reloadEntries(); return; }
    api.setEntries(es => [...(es || []), ...(data as CaDay[])]); api.say(`✓ Đã điền ${plan.length} buổi theo TKB`);
  };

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
      ['Tổng hợp theo lớp'], ['Loại', 'Lớp', 'Số buổi', 'Số ca', 'Ca bổ sung', 'Đơn giá', 'Thành tiền', 'Các ngày'],
      ...byClass.map(g => [LOAI_LABEL[g.loai], g.ten, g.buoi, g.ca, htStr(g.ht), g.gia.size === 1 ? [...g.gia][0] : 'nhiều mức', g.tien, g.ngay.join(' '),]),
      ['', 'Tổng', rows.length, rows.reduce((n, e) => n + e.so_ca, 0), '', '', rows.reduce((n, e) => n + e.so_ca * e.don_gia, 0), ''],
      [], ['Ca chính theo hình thức'], ['Hình thức', 'Số ca', 'Thành tiền'], ...htSum.map(h => [h.label, h.ca, h.tien]),
      [], ['Bảng chấm công'], ['Lớp', ...monthDays(month).map(d => `${Number(d.slice(8))} ${THU_NGAN[parseDay(d).getDay()]}`), 'Tổng ca', 'Thành tiền'],
      ...gridRows(loai, classes, entries).map(r => [`${r.name} (${LOAI_SHORT[r.loai].toLowerCase()})`, ...monthDays(month).map(d => r.cells.get(d)?.so_ca || ''),
        [...r.cells.values()].reduce((n, e) => n + e.so_ca, 0), [...r.cells.values()].reduce((n, e) => n + e.tien, 0)]),
      [], ['Chi tiết theo ngày'], ['Ngày', 'Thứ', 'Loại', 'Hình thức', 'Lớp', 'Buổi', 'Số ca', 'Đơn giá', 'Thành tiền', 'Ghi chú'],
      ...rows.map(e => [shortDay(e.ngay) + '/' + e.ngay.slice(0, 4), THU[parseDay(e.ngay).getDay()], LOAI_LABEL[e.loai], htLabel(htOf(e)), e.ten_lop, buoiLabel(e.buoi), e.so_ca, e.don_gia, e.so_ca * e.don_gia, e.note]),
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
          {([['', 'Tất cả'], ['chinh', 'Ca chính'], ['them', 'Ca dạy thêm'], ['bo_tro', 'Dạy bổ trợ']] as const).map(([k, l]) => <button key={k} role="radio" aria-checked={loai === k} className={loai === k ? 'on' : ''} onClick={() => setLoai(k)}>{l}</button>)}
        </div>
        <div className="row" style={{ marginLeft: 'auto' }}>
          {stale.length > 0 && <button className="btn ghost small" onClick={applyPrices} title="Một số ca đang theo giá cũ của lớp"><Icon name="reset" size={15} />Áp giá mới ({stale.length})</button>}
          <button className="btn ghost small" onClick={() => window.print()} disabled={!rows.length}><Icon name="print" size={15} />In</button>
          <button className="btn small" onClick={csv} disabled={!rows.length}><Icon name="print" size={15} />Xuất Excel (CSV)</button>
        </div>
      </div>

      <h2 className="cd-print-title">Báo cáo ca dạy {monthLabel(month).toLowerCase()}{loai ? ` · ${LOAI_LABEL[loai]}` : ''}</h2>
      <div className="cd-tiles">
        <div className="cd-tile t-chinh"><i><Icon name="school" size={20} /></i><span>Ca dạy chính</span><b>{S.chinh.ca} <small>ca</small></b><em>{money(S.chinh.tien)}</em></div>
        <div className="cd-tile t-them"><i><Icon name="teacher" size={20} /></i><span>Ca dạy thêm</span><b>{S.them.ca} <small>ca</small></b><em>{money(S.them.tien)}</em></div>
        <div className="cd-tile t-bo_tro"><i><Icon name={LOAI_ICON.bo_tro} size={20} /></i><span>Dạy bổ trợ</span><b>{S.bo_tro.ca} <small>ca</small></b><em>{money(S.bo_tro.tien)}</em></div>
        <div className="cd-tile t-all"><i><Icon name="calendar" size={20} /></i><span>Tổng cộng</span><b>{S.all.ca} <small>ca</small></b><em>{days} ngày có dạy</em></div>
        <div className="cd-tile t-money"><i><Icon name="coins" size={20} /></i><span>Tổng tiền{loai ? ` · ${LOAI_LABEL[loai].toLowerCase()}` : ''}</span><b className="cd-money-big">{money(loai ? S[loai].tien : S.all.tien)}</b><em>{monthLabel(month)}</em></div>
      </div>

      {(!loai || loai === 'chinh') && htSum.some(h => h.key !== 'lich' && h.ca) && (
        <div className="cd-htsum">
          <span className="muted small">Ca chính ở trung tâm:</span>
          {htSum.filter(h => h.ca).map(h => <span key={h.key} className={'cd-httag h-' + h.key}>{h.label} <b>{h.ca}</b> ca{h.tien ? ` · ${money(h.tien)}` : ''}</span>)}
        </div>
      )}

      <section className="card cd-block cd-tkbpanel no-print">
        <div className="cd-bh">
          <i className="cd-bh-ico"><Icon name="clock" size={20} /></i>
          <div><h3>Thời khóa biểu</h3><small>{api.tkbErr ? TKB_MISSING : kyMonth.length
            ? <>{kyMonth.map(k => `${k.ten} (${shortDay(k.tu_ngay)} – ${shortDay(k.den_ngay)})`).join(', ')} · {plan.length ? <>còn <b>{plan.length}</b> buổi chưa tích đến {shortDay(fillEnd)}</> : fillEnd < from ? 'tháng chưa tới' : 'đã đủ ca theo lịch'}</>
            : api.kys.length ? 'Tháng này không thuộc kỳ nào.' : 'Chưa có thời khóa biểu. Lập TKB theo kỳ để điền ca tự động.'}</small></div>
          <button className="btn ghost small" onClick={goTkb}><Icon name="edit" size={15} />{api.kys.length ? 'Sửa TKB' : 'Lập TKB'}</button>
          {kyMonth.length > 0 && <button className="btn small cd-fill" onClick={fill} disabled={filling || !plan.length}><Icon name="reset" size={15} />Cập nhật theo TKB{plan.length ? ` (${plan.length})` : ''}</button>}
        </div>
      </section>

      <MonthGrid month={month} loai={loai} classes={classes} entries={entries} api={api} />

      {!rows.length ? <p className="card muted">Tháng này chưa tích ca nào{loai ? ` ở sheet ${LOAI_LABEL[loai].toLowerCase()}` : ''}.</p> : <>
        <section className="card">
          <h3 className="cd-h3"><Icon name="users" size={18} />Tổng hợp theo lớp</h3>
          <div className="dm-tablewrap"><table className="t dm-table cd-table">
            <thead><tr><th>Loại</th><th>Lớp</th><th className="n">Số buổi</th><th className="n">Số ca</th><th>Ca bổ sung</th><th className="n">Đơn giá</th><th className="n">Thành tiền</th><th>Các ngày</th></tr></thead>
            <tbody>
              {byClass.map((g, i) => (
                <tr key={i}>
                  <td><span className={'chip ' + LOAI_CHIP[g.loai]}>{LOAI_SHORT[g.loai]}</span></td>
                  <td><b>{g.ten}</b></td><td className="n">{g.buoi}</td><td className="n"><b>{g.ca}</b></td>
                  <td className="cd-days">{htStr(g.ht) || <span className="muted">—</span>}</td>
                  <td className="n">{g.gia.size === 1 ? money([...g.gia][0]) : 'nhiều mức'}</td><td className="n"><b>{money(g.tien)}</b></td>
                  <td className="cd-days">{g.ngay.join(', ')}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td /><td><b>Tổng</b></td><td className="n">{rows.length}</td><td className="n"><b>{rows.reduce((n, e) => n + e.so_ca, 0)}</b></td><td /><td /><td className="n"><b>{money(rows.reduce((n, e) => n + e.so_ca * e.don_gia, 0))}</b></td><td /></tr></tfoot>
          </table></div>
        </section>

        <section className="card">
          <h3 className="cd-h3"><Icon name="book" size={18} />Chi tiết theo ngày</h3>
          <div className="dm-tablewrap"><table className="t dm-table cd-table">
            <thead><tr><th>Ngày</th><th>Lớp</th><th>Loại</th><th>Hình thức</th><th>Buổi</th><th className="n">Số ca</th><th className="n">Thành tiền</th><th>Ghi chú</th></tr></thead>
            <tbody>
              {rows.map((e, i) => {
                const newDay = i === 0 || rows[i - 1].ngay !== e.ngay;
                return (
                  <tr key={e.id} className={newDay ? 'cd-newday' : ''}>
                    <td>{newDay && <button className="cd-daylink no-print-style" onClick={() => open(e.loai, e.ngay)} title="Mở ngày này để sửa">{THU_NGAN[parseDay(e.ngay).getDay()]} {shortDay(e.ngay)}</button>}</td>
                    <td><b>{e.ten_lop}</b></td><td>{LOAI_SHORT[e.loai]}</td>
                    <td>{htOf(e) === 'lich' ? <span className="muted">Theo lịch</span> : <span className={'cd-httag h-' + htOf(e)}>{htLabel(htOf(e))}</span>}</td><td>{buoiLabel(e.buoi) || '—'}</td>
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


/* ========== Bảng chấm công tháng: dòng = lớp, cột = ngày ========== */
/** Một ô = mọi ca của lớp trong ngày (theo lịch + bổ sung) */
type Cell = { so_ca: number; tien: number; extra?: HinhThuc; lich?: CaDay; es: CaDay[]; note: string; buoi: Buoi };
type GridRow = { key: string; loai: Loai; name: string; lop: DayLop | null; cells: Map<string, Cell> };
function gridRows(loai: '' | Loai, classes: DayLop[], entries: CaDay[]): GridRow[] {
  const rows = new Map<string, GridRow>();
  LOAIS.filter(l => !loai || l === loai).forEach(l => {
    classes.filter(c => c.loai === l && c.active).forEach(c => rows.set(`l${c.id}`, { key: `l${c.id}`, loai: l, name: c.name, lop: c, cells: new Map() }));
  });
  entries.filter(e => !loai || e.loai === loai).forEach(e => {
    const lop = e.lop_id ? classes.find(c => c.id === e.lop_id) || null : null;
    const key = lop ? `l${lop.id}` : `n${e.loai}|${fold(e.ten_lop)}`;
    const r = rows.get(key) || { key, loai: e.loai, name: lop?.name || e.ten_lop, lop, cells: new Map<string, Cell>() } as GridRow;
    const c = r.cells.get(e.ngay) || ({ so_ca: 0, tien: 0, es: [], note: '', buoi: e.buoi } as Cell);
    const h = htOf(e);
    c.so_ca += e.so_ca; c.tien += e.so_ca * e.don_gia; c.es.push(e);
    if (h === 'lich') c.lich = e; else c.extra = h;
    c.note = c.es.map(x => (htOf(x) === 'lich' ? x.note : [htLabel(htOf(x)), x.note].filter(Boolean).join(': '))).filter(Boolean).join(' · ');
    r.cells.set(e.ngay, c);
    rows.set(key, r);
  });
  return [...rows.values()].sort((a, b) => loaiOrder(a.loai) - loaiOrder(b.loai) || (a.lop?.sort_order ?? 999) - (b.lop?.sort_order ?? 999) || a.name.localeCompare(b.name, 'vi'));
}
const monthDays = (ym: string) => { const n = parseDay(monthRange(ym).to).getDate(); return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`); };

function MonthGrid({ month, loai, classes, entries, api }: { month: string; loai: '' | Loai; classes: DayLop[]; entries: CaDay[]; api: Api }) {
  const rows = gridRows(loai, classes, entries);
  const days = monthDays(month);
  const t = today();
  const [edit, setEdit] = useState<string | null>(null);
  const [val, setVal] = useState('');
  const dayTotal = (d: string) => rows.reduce((n, r) => n + (r.cells.get(d)?.so_ca || 0), 0);
  const rowCa = (r: GridRow) => [...r.cells.values()].reduce((n, e) => n + e.so_ca, 0);
  const rowTien = (r: GridRow) => [...r.cells.values()].reduce((n, e) => n + e.tien, 0);

  const done = useRef<string | null>(null);
  // ô của lớp: sửa phần ca theo lịch (ca bổ sung sửa ở sheet ngày); dòng không gắn lớp: sửa ca đầu tiên
  const target = (r: GridRow, d: string) => { const c = r.cells.get(d); return r.lop ? c?.lich : c?.es[0]; };
  const startEdit = (r: GridRow, d: string) => { if (!r.lop && !r.cells.get(d)) return; done.current = null; setEdit(`${r.key}|${d}`); setVal(String(target(r, d)?.so_ca || '')); };
  const commit = async (r: GridRow, d: string, next?: { r: GridRow; d: string }) => {
    const k = `${r.key}|${d}`;
    if (done.current === k) return;
    done.current = k;
    if (next) startEdit(next.r, next.d); else setEdit(null);
    const n = Math.max(0, Math.min(20, Math.round(Number(val) || 0)));
    const e = target(r, d);
    if (!n && e) {
      api.setEntries(es => (es || []).filter(x => x.id !== e.id));
      const { error } = await sb.from('ca_day').delete().eq('id', e.id);
      if (error) { api.fail(error.message); api.reloadEntries(); } else api.say(`Đã xóa ${r.name} · ${shortDay(d)}`);
    } else if (n && e && e.so_ca !== n) {
      api.setEntries(es => (es || []).map(x => (x.id === e.id ? { ...x, so_ca: n } : x)));
      const { error } = await sb.from('ca_day').update({ so_ca: n, updated_at: new Date().toISOString() }).eq('id', e.id);
      if (error) { api.fail(error.message); api.reloadEntries(); } else api.say(`${r.name} · ${shortDay(d)}: ${n} ca`);
    } else if (n && !e && r.lop) {
      const row = { owner_id: api.uid, lop_id: r.lop.id, ngay: d, loai: r.loai, ten_lop: r.lop.name, so_ca: n, buoi: r.lop.buoi, don_gia: r.lop.don_gia, note: '', hinh_thuc: 'lich' as HinhThuc };
      const { data, error } = await sb.from('ca_day').insert(row).select().single();
      if (error) { api.fail(error.message); api.reloadEntries(); } else { api.setEntries(es => [...(es || []), data as CaDay]); api.say(`${r.name} · ${shortDay(d)}: ${n} ca`); }
    }
  };
  const move = (ri: number, di: number) => {
    const r = rows[ri], d = days[di];
    return r && d && (r.lop || r.cells.get(d)) ? { r, d } : undefined;
  };

  let lastLoai: Loai | null = null;
  return (
    <section className="card cg-card">
      <div className="cg-head">
        <h3 style={{ margin: 0 }}><Icon name="calendar" size={20} />Bảng chấm công {monthLabel(month).toLowerCase()}</h3>
        <span className="muted small no-print">Bấm vào ô để gõ số ca (0 hoặc để trống = xóa) · Enter lưu, Tab sang ô bên phải</span>
      </div>
      {!rows.length ? <p className="muted" style={{ margin: 0 }}>Chưa có lớp nào. Thêm lớp ở sheet Ca dạy chính, Ca dạy thêm hoặc Dạy bổ trợ.</p> : (
        <div className="cg-wrap">
          <table className="cg">
            <thead>
              <tr><th className="cg-name">Lớp</th>{days.map(d => { const w = parseDay(d).getDay(); return <th key={d} className={'cg-day' + (w === 0 || w === 6 ? ' we' : '') + (d === t ? ' td' : '')}><b>{Number(d.slice(8))}</b><small>{THU_NGAN[w]}</small></th>; })}<th className="cg-sum">Tổng ca</th><th className="cg-sum">Thành tiền</th></tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => {
                const head = !loai && r.loai !== lastLoai ? (lastLoai = r.loai, <tr key={'h' + r.loai} className={'cg-group g-' + r.loai}><td className="cg-name"><span>{LOAI_LABEL[r.loai]}</span></td><td colSpan={days.length + 2} /></tr>) : null;
                return [head, (
                  <tr key={r.key} className={'g-' + r.loai}>
                    <td className="cg-name"><b>{r.name}</b>{r.lop?.don_gia ? <small>{money(r.lop.don_gia)}/ca</small> : null}</td>
                    {days.map((d, di) => {
                      const e = r.cells.get(d), w = parseDay(d).getDay(), k = `${r.key}|${d}`;
                      return (
                        <td key={d} className={'cg-c' + (w === 0 || w === 6 ? ' we' : '') + (e ? ' has' : '') + (d === t ? ' td' : '') + (e?.extra ? ' x-' + e.extra : '')}>
                          {edit === k ? (
                            <input className="cg-in" autoFocus inputMode="numeric" value={val} aria-label={`${r.name} ngày ${shortDay(d)}`}
                              onChange={x => setVal(x.target.value.replace(/\D/g, '').slice(0, 2))}
                              onBlur={() => commit(r, d)}
                              onKeyDown={x => {
                                if (x.key === 'Enter') { x.preventDefault(); commit(r, d, move(ri + 1, di)); }
                                else if (x.key === 'Tab') { x.preventDefault(); commit(r, d, move(ri, di + (x.shiftKey ? -1 : 1))); }
                                else if (x.key === 'Escape') { done.current = k; setEdit(null); }
                              }} />
                          ) : (
                            <button type="button" onClick={() => startEdit(r, d)} disabled={!r.lop && !e} title={e ? [buoiLabel(e.buoi), e.note].filter(Boolean).join(' · ') || undefined : undefined}
                              aria-label={`${r.name} ${dayLabel(d)}: ${e ? e.so_ca + ' ca' + (e.extra ? ', có ' + htLabel(e.extra).toLowerCase() : '') : 'chưa dạy'}`}>{e ? e.so_ca : ''}{e?.note ? <i aria-hidden="true">•</i> : null}</button>
                          )}
                        </td>
                      );
                    })}
                    <td className="cg-sum"><b>{rowCa(r) || ''}</b></td>
                    <td className="cg-sum">{rowTien(r) ? money(rowTien(r)) : ''}</td>
                  </tr>
                )];
              })}
            </tbody>
            <tfoot>
              <tr><td className="cg-name">Tổng / ngày</td>{days.map(d => { const w = parseDay(d).getDay(); return <td key={d} className={w === 0 || w === 6 ? 'we' : ''}>{dayTotal(d) || ''}</td>; })}
                <td className="cg-sum"><b>{rows.reduce((n, r) => n + rowCa(r), 0)}</b></td><td className="cg-sum"><b>{money(rows.reduce((n, r) => n + rowTien(r), 0))}</b></td></tr>
            </tfoot>
          </table>
        </div>
      )}
      {rows.length > 0 && <div className="cd-legend cg-legend">{EXTRA.map(h => <span key={h.key}><i className={'l-x x-' + h.key} />{h.label}</span>)}<span><i className="l-note">•</i>Có ghi chú</span></div>}
    </section>
  );
}

/* ========== Thời khóa biểu theo kỳ: dòng = lớp, cột = thứ ========== */
function Tkb({ classes, api, goSheet }: { classes: DayLop[]; api: Api; goSheet: () => void }) {
  const kys = api.kys;
  const cur = kyOf(today(), kys);
  const [kyId, setKyId] = useState<number | null>(cur?.id ?? kys.at(-1)?.id ?? null);
  const ky = kys.find(k => k.id === kyId) || null;
  const [form, setForm] = useState<null | 'new' | 'edit'>(kys.length ? null : 'new');
  const [sel, setSel] = useState<{ lop: number; thu: number } | null>(null);
  const [imp, setImp] = useState(false);
  const rows = LOAIS.flatMap(l => classes.filter(c => c.loai === l && c.active));
  const slots = ky ? api.lich.filter(l => l.ky_id === ky.id) : [];
  const slot = (lop: number, thu: number) => slots.find(l => l.lop_id === lop && l.thu === thu);
  const selSlot = sel ? slot(sel.lop, sel.thu) : undefined;
  useEffect(() => { if (kyId && !kys.some(k => k.id === kyId)) setKyId(cur?.id ?? kys.at(-1)?.id ?? null); }, [kys]); // eslint-disable-line react-hooks/exhaustive-deps

  if (api.tkbErr) return <Msg text={/tkb_/.test(api.tkbErr) ? TKB_MISSING : api.tkbErr} kind="err" />;

  const add = async (c: DayLop, thu: number) => {
    const row = { owner_id: api.uid, ky_id: ky!.id, lop_id: c.id, thu, buoi: c.buoi, so_ca: 1 };
    const { data, error } = await sb.from('tkb_lich').insert(row).select().single();
    if (error) return api.fail('Không lưu được: ' + error.message);
    api.setLich(ls => [...ls, data as TkbLich]); setSel({ lop: c.id, thu }); api.say(`+ ${c.name} · ${THU_TKB[thu]}`);
  };
  const upd = async (l: TkbLich, p: Partial<TkbLich>) => {
    api.setLich(ls => ls.map(x => (x.id === l.id ? { ...x, ...p } : x)));
    const { error } = await sb.from('tkb_lich').update(p).eq('id', l.id);
    if (error) { api.fail(error.message); api.reloadTkb(); } else api.say('Đã lưu');
  };
  const del = async (l: TkbLich) => {
    api.setLich(ls => ls.filter(x => x.id !== l.id)); setSel(null);
    const { error } = await sb.from('tkb_lich').delete().eq('id', l.id);
    if (error) { api.fail(error.message); api.reloadTkb(); } else api.say('Đã bỏ khỏi TKB');
  };
  const delKy = async () => {
    if (!ky || !confirm(`Xóa kỳ “${ky.ten}” và lịch trong kỳ? Các ca đã tích vẫn giữ nguyên.`)) return;
    const { error } = await sb.from('tkb_ky').delete().eq('id', ky.id);
    if (error) return api.fail(error.message);
    api.say(`Đã xóa ${ky.ten}`); setKyId(null); await api.reloadTkb();
  };
  const perThu = (thu: number) => slots.filter(l => l.thu === thu && rows.some(c => c.id === l.lop_id)).reduce((n, l) => n + l.so_ca, 0);
  const perLop = (lop: number) => slots.filter(l => l.lop_id === lop).reduce((n, l) => n + l.so_ca, 0);
  const selLop = sel ? classes.find(c => c.id === sel.lop) : undefined;
  let lastLoai: Loai | null = null;

  return (
    <div className="stack cd-tkb">
      <section className="card cd-block">
        <div className="cd-bh">
          <i className="cd-bh-ico"><Icon name="calendar" size={20} /></i>
          <div><h3>Kỳ thời khóa biểu</h3><small>Mỗi kỳ có lịch trong tuần riêng. Đổi lịch giữa kỳ: sửa trực tiếp, hoặc tạo kỳ mới từ ngày đổi (sao chép lịch cũ).</small></div>
          {form === null && <button className="btn small cd-add" onClick={() => setForm('new')}><Icon name="plus" size={15} />Kỳ mới</button>}
        </div>
        <div className="cd-kys">
          {kys.length === 0 && form === null && <p className="muted" style={{ margin: 0 }}>Chưa có kỳ nào.</p>}
          {kys.map(k => (
            <button key={k.id} className={'cd-ky' + (k.id === kyId ? ' on' : '')} onClick={() => { setKyId(k.id); setSel(null); setForm(null); }} aria-pressed={k.id === kyId}>
              <b>{k.ten}</b><small>{shortDay(k.tu_ngay)}/{k.tu_ngay.slice(2, 4)} – {shortDay(k.den_ngay)}/{k.den_ngay.slice(2, 4)}</small>
              {cur?.id === k.id && <em>Đang áp dụng</em>}
            </button>
          ))}
          {ky && form === null && <span className="row cd-ky-acts">
            <button className="icon-btn" onClick={() => setForm('edit')} aria-label={`Sửa kỳ ${ky.ten}`}><Icon name="edit" size={15} /></button>
            <button className="icon-btn" onClick={delKy} aria-label={`Xóa kỳ ${ky.ten}`}><Icon name="trash" size={15} /></button>
          </span>}
        </div>
        {form && <KyForm mode={form} ky={form === 'edit' ? ky : null} copyFrom={ky} api={api} done={id => { setForm(null); if (id) setKyId(id); }} />}
      </section>

      {ky && (
        <section className="card cd-block">
          <div className="cd-bh">
            <i className="cd-bh-ico"><Icon name="clock" size={20} /></i>
            <div><h3>Lịch trong tuần · {ky.ten}</h3><small>Bấm ô trống để thêm lớp vào thứ đó, bấm ô đã có để sửa số ca, buổi</small></div>
            <span className="row cd-tkb-io">
              <button className="btn small cd-imp" onClick={() => { setImp(v => !v); setSel(null); }} aria-expanded={imp}><Icon name="upload" size={15} />Nhập từ Excel</button>
              <button className="btn ghost small" onClick={() => downloadTkb(ky, slots, classes)} title={slots.length ? 'Tải lịch kỳ này ra Excel để sửa rồi nhập lại' : 'Tải file mẫu trống'}><Icon name="download" size={15} />{slots.length ? 'Tải ra Excel' : 'Tải file mẫu'}</button>
            </span>
            <span className="cd-bh-pill"><b>{slots.filter(l => rows.some(c => c.id === l.lop_id)).reduce((n, l) => n + l.so_ca, 0)}</b> ca/tuần</span>
          </div>
          {imp && <TkbImport ky={ky} classes={classes} slots={slots} api={api} close={() => setImp(false)} />}
          {!rows.length ? (
            <div className="cd-empty"><p>Chưa có lớp nào. Thêm lớp ở sheet <button className="linkish" onClick={goSheet}>Ca dạy chính</button> trước.</p></div>
          ) : (
            <div className="cg-wrap">
              <table className="cg tkb-g">
                <thead><tr><th className="cg-name">Lớp</th>{[1, 2, 3, 4, 5, 6, 7].map(t => <th key={t} className={'cg-day' + (t >= 6 ? ' we' : '')}><b>{THU_TKB_NGAN[t]}</b></th>)}<th className="cg-sum">Ca/tuần</th></tr></thead>
                <tbody>
                  {rows.map(c => {
                    const head = c.loai !== lastLoai ? (lastLoai = c.loai, <tr key={'h' + c.loai} className={'cg-group g-' + c.loai}><td className="cg-name"><span>{LOAI_LABEL[c.loai]}</span></td><td colSpan={8} /></tr>) : null;
                    return [head, (
                      <tr key={c.id} className={'g-' + c.loai}>
                        <td className="cg-name"><b>{c.name}</b>{c.don_gia ? <small>{money(c.don_gia)}/ca</small> : null}</td>
                        {[1, 2, 3, 4, 5, 6, 7].map(t => {
                          const l = slot(c.id, t), on = sel?.lop === c.id && sel.thu === t;
                          return (
                            <td key={t} className={'cg-c tkb-c' + (t >= 6 ? ' we' : '') + (l ? ' has' : '') + (on ? ' sel' : '')}>
                              <button type="button" onClick={() => (l ? setSel(on ? null : { lop: c.id, thu: t }) : add(c, t))}
                                aria-label={`${c.name} ${THU_TKB[t]}: ${l ? `${l.so_ca} ca${l.buoi ? ' ' + buoiLabel(l.buoi) : ''}` : 'trống'}`}>
                                {l ? <><b>{l.so_ca}</b>{l.buoi && <small>{buoiLabel(l.buoi)}</small>}</> : <span className="tkb-plus">+</span>}
                              </button>
                            </td>
                          );
                        })}
                        <td className="cg-sum"><b>{perLop(c.id) || ''}</b></td>
                      </tr>
                    )];
                  })}
                </tbody>
                <tfoot><tr><td className="cg-name">Tổng / thứ</td>{[1, 2, 3, 4, 5, 6, 7].map(t => <td key={t} className={t >= 6 ? 'we' : ''}>{perThu(t) || ''}</td>)}<td className="cg-sum" /></tr></tfoot>
              </table>
            </div>
          )}
          {selSlot && selLop && (
            <div className="tkb-edit" role="group" aria-label="Sửa lịch">
              <b>{selLop.name} · {THU_TKB[selSlot.thu]}</b>
              <div className="cd-step" role="group" aria-label="Số ca">
                <button type="button" onClick={() => selSlot.so_ca > 1 && upd(selSlot, { so_ca: selSlot.so_ca - 1 })} disabled={selSlot.so_ca <= 1} aria-label="Bớt một ca">−</button>
                <span><b>{selSlot.so_ca}</b> ca</span>
                <button type="button" onClick={() => selSlot.so_ca < 20 && upd(selSlot, { so_ca: selSlot.so_ca + 1 })} aria-label="Thêm một ca">+</button>
              </div>
              <div className="cd-buoi" role="radiogroup" aria-label="Buổi">
                {BUOI.map(b => <button key={b.key} type="button" role="radio" aria-checked={selSlot.buoi === b.key} className={selSlot.buoi === b.key ? 'on' : ''} onClick={() => upd(selSlot, { buoi: selSlot.buoi === b.key ? '' : b.key })}>{b.label}</button>)}
              </div>
              <button className="btn ghost small" onClick={() => del(selSlot)}><Icon name="trash" size={15} />Bỏ khỏi TKB</button>
              <button className="icon-btn" onClick={() => setSel(null)} aria-label="Đóng"><Icon name="close" size={15} /></button>
            </div>
          )}
          <p className="muted small" style={{ margin: 0 }}>Hằng ngày, sheet Ca dạy chính sẽ đưa các lớp có lịch hôm đó lên đầu để tích nhanh. Ở Báo cáo tháng có nút <b>Cập nhật theo TKB</b> để điền cả tháng.</p>
        </section>
      )}
    </div>
  );
}

function KyForm({ mode, ky, copyFrom, api, done }: { mode: 'new' | 'edit'; ky: TkbKy | null; copyFrom: TkbKy | null; api: Api; done: (id?: number) => void }) {
  const t = today();
  const [y, m] = t.split('-').map(Number);
  // gợi ý: HK I từ 1/9 đến 15/1, HK II từ 16/1 đến 31/5
  const hk1 = m >= 8 || m === 1 ? { ten: `Học kỳ I ${m === 1 ? y - 1 : y}-${m === 1 ? y : y + 1}`, tu: `${m === 1 ? y - 1 : y}-09-01`, den: `${m === 1 ? y : y + 1}-01-15` } : null;
  const guess = hk1 && !(m === 1 && t > `${y}-01-15`) ? hk1 : { ten: `Học kỳ II ${y - 1}-${y}`, tu: `${y}-01-16`, den: `${y}-05-31` };
  const [ten, setTen] = useState(ky?.ten || guess.ten);
  const [tu, setTu] = useState(ky?.tu_ngay || (api.kys.length ? t : guess.tu));
  const [den, setDen] = useState(ky?.den_ngay || guess.den);
  const [copy, setCopy] = useState(!!copyFrom && mode === 'new');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!ten.trim()) return api.fail('Hãy đặt tên kỳ, ví dụ Học kỳ I.');
    if (!tu || !den || den < tu) return api.fail('Ngày kết thúc phải sau ngày bắt đầu.');
    setBusy(true);
    const row = { ten: ten.trim().slice(0, 80), tu_ngay: tu, den_ngay: den };
    if (mode === 'edit' && ky) {
      const { error } = await sb.from('tkb_ky').update(row).eq('id', ky.id);
      setBusy(false);
      if (error) return api.fail(error.message);
      api.say('Đã lưu kỳ'); await api.reloadTkb(); return done(ky.id);
    }
    const { data, error } = await sb.from('tkb_ky').insert({ ...row, owner_id: api.uid }).select().single();
    if (error) { setBusy(false); return api.fail(error.message); }
    const nk = data as TkbKy;
    // kỳ cũ đang chạy qua ngày bắt đầu kỳ mới → kết thúc kỳ cũ trước một ngày
    const cut = api.kys.filter(k => k.tu_ngay < tu && k.den_ngay >= tu);
    await Promise.all(cut.map(k => sb.from('tkb_ky').update({ den_ngay: addDays(tu, -1) }).eq('id', k.id)));
    if (copy && copyFrom) {
      const src = api.lich.filter(l => l.ky_id === copyFrom.id).map(l => ({ owner_id: api.uid, ky_id: nk.id, lop_id: l.lop_id, thu: l.thu, buoi: l.buoi, so_ca: l.so_ca }));
      if (src.length) { const r = await sb.from('tkb_lich').insert(src); if (r.error) api.fail('Không chép được lịch: ' + r.error.message); }
    }
    setBusy(false);
    api.say(`Đã tạo ${nk.ten}` + (cut.length ? ` · ${cut.map(k => k.ten).join(', ')} kết thúc ${shortDay(addDays(tu, -1))}` : ''));
    await api.reloadTkb(); done(nk.id);
  };
  return (
    <div className="dm-form cd-form cd-kyform" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); save(); } if (e.key === 'Escape') done(); }}>
      <label className="f">Tên kỳ<input className="in" autoFocus value={ten} maxLength={80} onChange={e => setTen(e.target.value)} placeholder="Học kỳ I 2026-2027" /></label>
      <label className="f">Từ ngày<input className="in" type="date" value={tu} onChange={e => setTu(e.target.value)} /></label>
      <label className="f">Đến ngày<input className="in" type="date" value={den} onChange={e => setDen(e.target.value)} /></label>
      {mode === 'new' && copyFrom && <label className="cd-copy"><input type="checkbox" checked={copy} onChange={e => setCopy(e.target.checked)} /> Sao chép lịch từ <b>{copyFrom.ten}</b></label>}
      <div className="row dm-form-acts">
        <button className="btn small" onClick={save} disabled={busy}><Icon name="check" size={15} />{mode === 'new' ? 'Tạo kỳ' : 'Lưu'}</button>
        {(mode === 'edit' || api.kys.length > 0) && <button className="btn ghost small" onClick={() => done()}>Hủy</button>}
      </div>
    </div>
  );
}

/* ========== Nhập / xuất thời khóa biểu bằng Excel ========== */
function downloadTkb(ky: TkbKy, slots: TkbLich[], classes: DayLop[]) {
  const named = slots.map(l => ({ name: classes.find(c => c.id === l.lop_id)?.name || '', thu: l.thu, buoi: l.buoi, so_ca: l.so_ca })).filter(x => x.name);
  const bytes = makeTkbXlsx(tkbGrid(named), TKB_GUIDE);
  const blob = new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = named.length ? `thoi-khoa-bieu-${fold(ky.ten).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.xlsx` : 'mau-thoi-khoa-bieu.xlsx';
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function TkbImport({ ky, classes, slots, api, close }: { ky: TkbKy; classes: DayLop[]; slots: TkbLich[]; api: Api; close: () => void }) {
  const [res, setRes] = useState<(ParseResult & { src: string }) | null>(null);
  const [paste, setPaste] = useState('');
  const [mode, setMode] = useState<'thay' | 'gop'>(slots.length ? 'thay' : 'gop');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const active = classes.filter(c => c.active);
  // khớp tên: bỏ dấu, bỏ khoảng trắng, bỏ chữ "lớp"
  const key = (s: string) => fold(s).replace(/^lop\s+/, '').replace(/\s+/g, '');
  const find = (name: string) => active.find(c => key(c.name) === key(name)) || classes.find(c => key(c.name) === key(name));
  const names = res ? [...new Map(res.slots.map(x => [key(x.name), x.name])).values()] : [];
  const unknown = names.filter(n => !find(n));
  const hidden = names.map(find).filter((c): c is DayLop => !!c && !c.active);

  const take = (p: ReturnType<typeof parseFirst>, src: string) => {
    if (!p) { setRes(null); setErr('Không thấy dòng tiêu đề có các thứ (Thứ 2, Thứ 3 … Chủ nhật). Hãy dùng file mẫu.'); return; }
    if (!p.slots.length) { setRes(null); setErr(`Đã thấy các cột thứ${p.sheet ? ` ở trang “${p.sheet}”` : ''} nhưng chưa có ô nào ghi tên lớp.`); return; }
    setErr(''); setRes({ ...p, src });
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      if (/\.xlsx$/i.test(f.name)) take(parseFirst(readXlsx(await f.arrayBuffer())), f.name);
      else if (/\.(csv|txt|tsv)$/i.test(f.name)) take(parseFirst([{ name: '', grid: readText(await f.text()) }]), f.name);
      else setErr('Chỉ nhận file .xlsx hoặc .csv. File .xls cũ: mở bằng Excel rồi “Lưu thành” .xlsx.');
    } catch (e) { setRes(null); setErr('Không đọc được file: ' + String((e as Error).message)); }
  };

  const run = async () => {
    if (!res) return;
    setBusy(true);
    try {
      // 1. tạo lớp chưa có (sheet ca dạy chính), hiện lại lớp đang ẩn
      const map = new Map<string, number>();
      names.forEach(n => { const c = find(n); if (c) map.set(key(n), c.id); });
      if (unknown.length) {
        const chinh = classes.filter(c => c.loai === 'chinh');
        const price = chinh.at(-1)?.don_gia || 0;
        const base = chinh.at(-1)?.sort_order ?? 0;
        const made = await must(sb.from('day_lop').insert(unknown.map((n, i) => ({ owner_id: api.uid, loai: 'chinh', name: n, don_gia: price, buoi: '', note: '', active: true, sort_order: base + i + 1 }))).select()) as DayLop[];
        made.forEach(c => map.set(key(c.name), c.id));
      }
      if (hidden.length) await must(sb.from('day_lop').update({ active: true }).in('id', hidden.map(c => c.id)));
      // 2. bỏ lịch cũ: thay toàn bộ, hoặc chỉ các ô (lớp, thứ) có trong file
      const rows = res.slots.map(x => ({ owner_id: api.uid, ky_id: ky.id, lop_id: map.get(key(x.name))!, thu: x.thu, buoi: x.buoi || classes.find(c => c.id === map.get(key(x.name)))?.buoi || '', so_ca: x.so_ca }));
      // cùng lớp ghi 2 tên khác nhau (8A1 / Lớp 8A1) → gộp
      const merged = new Map<string, typeof rows[number]>();
      rows.forEach(r => { const k = `${r.lop_id}|${r.thu}`; const o = merged.get(k); if (o) o.so_ca = Math.min(20, o.so_ca + r.so_ca); else merged.set(k, { ...r }); });
      const drop = mode === 'thay' ? slots : slots.filter(l => merged.has(`${l.lop_id}|${l.thu}`));
      if (drop.length) await must(sb.from('tkb_lich').delete().in('id', drop.map(l => l.id)));
      await must(sb.from('tkb_lich').insert([...merged.values()]));
      api.say(`✓ Đã nhập ${merged.size} buổi vào ${ky.ten}` + (unknown.length ? ` · thêm ${unknown.length} lớp mới` : ''));
      await Promise.all([api.reloadClasses(), api.reloadTkb()]);
      close();
    } catch (e) { api.fail('Không nhập được: ' + String((e as Error).message)); await api.reloadTkb(); }
    setBusy(false);
  };

  // gom theo tên đã chuẩn hóa ("8a1" = "Lớp 8A1"), hiển thị tên lớp có sẵn nếu khớp
  const byName = new Map<string, Map<number, ParsedSlotView>>();
  res?.slots.forEach(x => {
    const n = find(x.name)?.name || names.find(y => key(y) === key(x.name)) || x.name;
    const m = byName.get(n) || new Map<number, ParsedSlotView>();
    const o = m.get(x.thu);
    m.set(x.thu, o ? { so_ca: o.so_ca + x.so_ca, buoi: o.buoi || x.buoi } : { so_ca: x.so_ca, buoi: x.buoi });
    byName.set(n, m);
  });
  const total = res ? res.slots.reduce((n, x) => n + x.so_ca, 0) : 0;

  return (
    <div className="tkb-imp">
      <div className="tkb-imp-src">
        <label className="tkb-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
          <Icon name="upload" size={22} />
          <span><b>Chọn file Excel</b> (.xlsx, .csv) hoặc kéo thả vào đây</span>
          <small>Cột: Thứ 2 … Chủ nhật · mỗi dòng một ca · ô ghi tên lớp</small>
          <input type="file" accept=".xlsx,.csv,.txt,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} aria-label="Chọn file thời khóa biểu" />
        </label>
        <div className="tkb-paste">
          <textarea className="in" rows={4} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'Hoặc copy cả bảng trong Excel (gồm dòng Thứ 2, Thứ 3…) rồi dán vào đây'} aria-label="Dán bảng từ Excel" />
          <button className="btn ghost small" disabled={!paste.trim()} onClick={() => take(parseFirst([{ name: '', grid: readText(paste) }]), 'nội dung dán')}>Đọc bảng đã dán</button>
        </div>
      </div>
      {err && <Msg text={err} kind="err" />}
      {res && (
        <div className="tkb-prev">
          <p className="tkb-prev-h"><Icon name="check" size={16} />Đọc từ <b>{res.src}</b>: <b>{names.length}</b> lớp, <b>{res.slots.length}</b> buổi, <b>{total}</b> ca/tuần</p>
          {res.warnings.map(w => <p key={w} className="muted small" style={{ margin: 0 }}>⚠ {w}</p>)}
          <div className="cg-wrap">
            <table className="cg tkb-g">
              <thead><tr><th className="cg-name">Lớp trong file</th>{[1, 2, 3, 4, 5, 6, 7].map(t => <th key={t} className={'cg-day' + (t >= 6 ? ' we' : '')}><b>{THU_TKB_NGAN[t]}</b></th>)}</tr></thead>
              <tbody>{[...byName.entries()].map(([n, m]) => {
                const c = find(n);
                return (
                  <tr key={n}>
                    <td className="cg-name"><b>{n}</b>{!c ? <small className="tkb-new">Lớp mới</small> : !c.active ? <small className="tkb-new">Đang ẩn → hiện lại</small> : <small>Đã có · {LOAI_LABEL[c.loai]}</small>}</td>
                    {[1, 2, 3, 4, 5, 6, 7].map(t => { const v = m.get(t); return <td key={t} className={'cg-c tkb-c' + (t >= 6 ? ' we' : '') + (v ? ' has' : '')}>{v && <button type="button" tabIndex={-1} disabled><b>{v.so_ca}</b>{v.buoi && <small>{buoiLabel(v.buoi)}</small>}</button>}</td>; })}
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {unknown.length > 0 && <p className="muted small" style={{ margin: 0 }}>Sẽ tạo <b>{unknown.length}</b> lớp mới ở sheet Ca dạy chính ({unknown.join(', ')}). Đơn giá tạm lấy theo lớp gần nhất, sửa ở “Lớp của tôi”.</p>}
          <div className="tkb-mode" role="radiogroup" aria-label="Cách nhập">
            <label><input type="radio" checked={mode === 'thay'} onChange={() => setMode('thay')} /> Thay toàn bộ lịch của <b>{ky.ten}</b>{slots.length ? ` (đang có ${slots.length} buổi)` : ''}</label>
            <label><input type="radio" checked={mode === 'gop'} onChange={() => setMode('gop')} /> Gộp: giữ lịch cũ, ô trùng lớp + thứ lấy theo file</label>
          </div>
          <div className="row">
            <button className="btn small cd-imp" onClick={run} disabled={busy}><Icon name="check" size={15} />{busy ? 'Đang nhập…' : `Nhập vào ${ky.ten}`}</button>
            <button className="btn ghost small" onClick={close}>Hủy</button>
          </div>
        </div>
      )}
    </div>
  );
}
type ParsedSlotView = { so_ca: number; buoi: Buoi };
