'use client';
// Biểu đồ báo cáo điểm (SVG thuần, không thư viện). Màu: lớp = series-1 (xanh), học sinh đang chọn = series-2 (cam) — giữ cố định theo đối tượng.
import { useState } from 'react';
import { BANDS, avg, bandOf, f1, shortDay, to10, type RepData, type RepRow } from '@/lib/lophoc';

type Tip = { x: number; y: number; title: string; lines: { color?: string; label: string; value: string }[] } | null;

function TipBox({ tip }: { tip: Tip }) {
  if (!tip) return null;
  return (
    <div className="lh-tip" style={{ left: tip.x, top: tip.y }} role="status">
      <b>{tip.title}</b>
      {tip.lines.map((l, i) => <span key={i}>{l.color && <i style={{ background: l.color }} />}{l.label}<em>{l.value}</em></span>)}
    </div>
  );
}
/** vị trí chuột trong khung biểu đồ (px) */
const at = (e: React.MouseEvent, el: HTMLElement | null) => { const r = el?.getBoundingClientRect(); return r ? { x: e.clientX - r.left, y: e.clientY - r.top } : { x: 0, y: 0 }; };

export function LhCharts({ data, rows, stu, perBai }: { data: RepData; rows: RepRow[]; stu: RepRow | null; perBai: boolean }) {
  return (
    <div className="lh-viz stack">
      <Trend data={data} stu={stu} perBai={perBai} />
      <div className="lh-viz-2">
        <StudentBars rows={data.rows.filter(r => !stu || r.lop.id === stu.lop.id)} stu={stu} />
        <Bands rows={rows.length === 1 && stu ? data.rows.filter(r => r.lop.id === stu.lop.id) : rows} />
      </div>
    </div>
  );
}

/* ---- 1. Điểm TB theo bài (hoặc theo ngày khi xem tất cả lớp) ---- */
function Trend({ data, stu, perBai }: { data: RepData; stu: RepRow | null; perBai: boolean }) {
  const [tip, setTip] = useState<Tip>(null);
  const [hi, setHi] = useState<number | null>(null);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  // điểm trên trục x
  const pts = perBai
    ? data.bais.map((b, i) => {
      const same = data.bais.filter(x => x.ngay === b.ngay);
      const v = data.rows.map(r => r.cells.get(b.id)?.diem).filter((x): x is number => x != null).map(x => to10(Number(x), Number(b.thang_diem)));
      const s = stu?.cells.get(b.id)?.diem;
      return { key: String(b.id), x1: shortDay(b.ngay), x2: same.length > 1 ? b.ten : '', title: `${b.ten} · ${shortDay(b.ngay)}`, cls: avg(v), n: v.length, st: s == null ? null : to10(Number(s), Number(b.thang_diem)), i };
    })
    : [...new Set(data.bais.map(b => b.ngay))].map((d, i) => {
      const bs = data.bais.filter(b => b.ngay === d);
      const v = bs.flatMap(b => data.rows.map(r => r.cells.get(b.id)?.diem).filter((x): x is number => x != null).map(x => to10(Number(x), Number(b.thang_diem))));
      return { key: d, x1: shortDay(d), x2: `${bs.length} bài`, title: `Ngày ${shortDay(d)} · ${bs.length} bài`, cls: avg(v), n: v.length, st: null as number | null, i };
    });
  const W = 760, H = 260, L = 34, R = stu ? 96 : 20, T = 14, B = 40;
  const pw = W - L - R, ph = H - T - B;
  const X = (i: number) => L + (pts.length === 1 ? pw / 2 : (i / (pts.length - 1)) * pw);
  const Y = (v: number) => T + ph - (v / 10) * ph;
  const path = (key: 'cls' | 'st') => {
    let d = '', pen = false;
    pts.forEach(p => { const v = p[key]; if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(p.i).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; });
    return d;
  };
  const step = Math.max(1, Math.ceil(pts.length / 12)); // nhãn trục x thưa ra khi nhiều điểm
  const lastC = [...pts].reverse().find(p => p.cls != null), lastS = [...pts].reverse().find(p => p.st != null);
  const move = (e: React.MouseEvent<SVGRectElement>, i: number) => {
    const p = pts[i], m = at(e, box);
    setHi(i);
    setTip({ x: Math.min(m.x + 14, (box?.clientWidth || W) - 190), y: Math.max(0, m.y - 70), title: p.title, lines: [
      { color: 'var(--s1)', label: perBai ? 'TB lớp' : 'TB các lớp', value: p.cls == null ? '—' : `${f1(p.cls)} (${p.n} em)` },
      ...(stu ? [{ color: 'var(--s2)', label: stu.hs.name, value: p.st == null ? 'chưa có điểm' : f1(p.st) }] : []),
    ] });
  };
  return (
    <section className="card lh-chart">
      <div className="lh-chart-h">
        <h3>{stu ? `Điểm của ${stu.hs.name} so với trung bình lớp` : perBai ? 'Điểm trung bình lớp qua từng bài' : 'Điểm trung bình theo ngày (tất cả lớp)'}</h3>
        {stu && <div className="lh-legend"><span><i style={{ background: 'var(--s1)' }} />Trung bình lớp</span><span><i style={{ background: 'var(--s2)' }} />{stu.hs.name}</span></div>}
      </div>
      <div className="lh-plot" ref={setBox} onMouseLeave={() => { setTip(null); setHi(null); }}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Biểu đồ đường điểm trung bình theo thời gian, thang 10">
          {[0, 2, 4, 6, 8, 10].map(v => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className={v === 0 ? 'lh-base' : 'lh-grid'} /><text x={L - 8} y={Y(v) + 4} className="lh-ax" textAnchor="end">{v}</text></g>)}
          <line x1={L} x2={W - R} y1={Y(5)} y2={Y(5)} className="lh-ref" /><text x={L + 6} y={Y(5) - 5} className="lh-ax2">mốc 5</text>
          {pts.map(p => (p.i % step === 0 || p.i === pts.length - 1) && <g key={p.key}><text x={X(p.i)} y={H - B + 18} className="lh-ax" textAnchor="middle">{p.x1}</text>{p.x2 && <text x={X(p.i)} y={H - B + 31} className="lh-ax2" textAnchor="middle">{p.x2}</text>}</g>)}
          {hi != null && <line x1={X(hi)} x2={X(hi)} y1={T} y2={T + ph} className="lh-cross" />}
          <path d={path('cls')} className="lh-line s1" />
          {stu && <path d={path('st')} className="lh-line s2" />}
          {pts.map(p => p.cls != null && <circle key={'c' + p.key} cx={X(p.i)} cy={Y(p.cls)} r={hi === p.i ? 5.5 : 4} className="lh-dot s1" />)}
          {stu && pts.map(p => p.st != null && <circle key={'s' + p.key} cx={X(p.i)} cy={Y(p.st)} r={hi === p.i ? 5.5 : 4} className="lh-dot s2" />)}
          {stu && lastC && <text x={W - R + 10} y={Y(lastC.cls!) + 4} className="lh-end">TB lớp {f1(lastC.cls)}</text>}
          {stu && lastS && <text x={W - R + 10} y={Y(lastS.st!) + (lastC && Math.abs(Y(lastS.st!) - Y(lastC.cls!)) < 14 ? (lastS.st! >= lastC.cls! ? -10 : 18) : 4)} className="lh-end">Em {f1(lastS.st)}</text>}
          {pts.map(p => <rect key={'h' + p.key} x={X(p.i) - Math.max(8, pw / Math.max(1, pts.length) / 2)} width={Math.max(16, pw / Math.max(1, pts.length))} y={T} height={ph} fill="transparent" onMouseMove={e => move(e, p.i)} />)}
        </svg>
        <TipBox tip={tip} />
      </div>
    </section>
  );
}

/* ---- 2. Điểm TB từng học sinh (thanh ngang, cao → thấp) ---- */
function StudentBars({ rows, stu }: { rows: RepRow[]; stu: RepRow | null }) {
  const [tip, setTip] = useState<Tip>(null);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const rs = rows.filter(r => r.avg != null).sort((a, b) => b.avg! - a.avg!);
  const none = rows.length - rs.length;
  const classAvg = avg(rs.map(r => r.avg!));
  const W = 520, NL = 150, R = 44, BH = 18, GAP = 6, T = 22;
  const H = T + rs.length * (BH + GAP) + 6, pw = W - NL - R;
  const X = (v: number) => NL + (v / 10) * pw;
  return (
    <section className="card lh-chart">
      <div className="lh-chart-h"><h3>Điểm trung bình từng học sinh</h3>{stu && <div className="lh-legend"><span><i style={{ background: 'var(--s2)' }} />{stu.hs.name}</span><span><i style={{ background: 'var(--s1)' }} />Các bạn khác</span></div>}</div>
      {!rs.length ? <p className="muted" style={{ margin: 0 }}>Chưa có điểm.</p> : (
        <div className="lh-plot lh-scroll" ref={setBox} onMouseLeave={() => setTip(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Biểu đồ thanh điểm trung bình từng học sinh, thang 10" style={{ minHeight: Math.min(H, 120) }}>
            {[0, 5, 10].map(v => <g key={v}><line x1={X(v)} x2={X(v)} y1={T - 4} y2={H - 4} className={v === 0 ? 'lh-base' : 'lh-grid'} /><text x={X(v)} y={12} className="lh-ax" textAnchor="middle">{v}</text></g>)}
            {classAvg != null && <><line x1={X(classAvg)} x2={X(classAvg)} y1={T - 4} y2={H - 4} className="lh-ref" /><text x={X(classAvg) + 4} y={T - 8} className="lh-ax2">TB {f1(classAvg)}</text></>}
            {rs.map((r, i) => {
              const y = T + i * (BH + GAP), w = Math.max(2, X(r.avg!) - NL), me = stu?.hs.id === r.hs.id;
              return (
                <g key={r.hs.id} onMouseMove={e => { const m = at(e, box); setTip({ x: Math.min(m.x + 14, (box?.clientWidth || W) - 190), y: m.y - 56, title: r.hs.name, lines: [{ label: 'Điểm TB', value: f1(r.avg) }, { label: 'Số bài có điểm', value: String(r.scores10.length) }, { label: 'Xếp loại', value: bandOf(r.avg)?.label || '' }] }); }}>
                  <rect x={0} y={y - GAP / 2} width={W} height={BH + GAP} fill="transparent" />
                  <text x={NL - 8} y={y + BH / 2 + 4} className={'lh-name' + (me ? ' me' : '')} textAnchor="end">{r.hs.name.length > 22 ? r.hs.name.slice(0, 21) + '…' : r.hs.name}</text>
                  <path d={`M${NL},${y} h${w - 4} a4,4 0 0 1 4,4 v${BH - 8} a4,4 0 0 1 -4,4 h${-(w - 4)} z`} className={me ? 'lh-bar s2' : 'lh-bar s1'} />
                  <text x={NL + w + 6} y={y + BH / 2 + 4} className="lh-val">{f1(r.avg)}</text>
                </g>
              );
            })}
          </svg>
          <TipBox tip={tip} />
        </div>
      )}
      {none > 0 && <p className="muted small" style={{ margin: 0 }}>{none} em chưa có điểm trong khoảng này.</p>}
    </section>
  );
}

/* ---- 3. Phân bố xếp loại ---- */
function Bands({ rows }: { rows: RepRow[] }) {
  const [tip, setTip] = useState<Tip>(null);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const rs = rows.filter(r => r.avg != null);
  const order = [...BANDS].reverse(); // Yếu → Giỏi, trái sang phải
  const cnt = order.map(b => rs.filter(r => bandOf(r.avg)?.key === b.key).length);
  const max = Math.max(1, ...cnt);
  const W = 360, H = 230, L = 16, R = 16, T = 24, B = 44, pw = W - L - R, ph = H - T - B, cw = pw / order.length, bw = Math.min(56, cw - 18);
  return (
    <section className="card lh-chart">
      <div className="lh-chart-h"><h3>Phân bố xếp loại</h3><span className="muted small">{rs.length} em có điểm TB</span></div>
      {!rs.length ? <p className="muted" style={{ margin: 0 }}>Chưa có điểm.</p> : (
        <div className="lh-plot" ref={setBox} onMouseLeave={() => setTip(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Biểu đồ cột số học sinh theo xếp loại">
            <line x1={L} x2={W - R} y1={T + ph} y2={T + ph} className="lh-base" />
            {order.map((b, i) => {
              const h = (cnt[i] / max) * ph, x = L + i * cw + (cw - bw) / 2, y = T + ph - h;
              return (
                <g key={b.key} onMouseMove={e => { const m = at(e, box); setTip({ x: Math.min(m.x + 14, (box?.clientWidth || W) - 190), y: m.y - 56, title: `${b.label} (${b.sub})`, lines: [{ label: 'Số em', value: `${cnt[i]} / ${rs.length}` }, { label: 'Tỉ lệ', value: Math.round((cnt[i] / rs.length) * 100) + '%' }] }); }}>
                  <rect x={L + i * cw} y={T} width={cw} height={ph} fill="transparent" />
                  {cnt[i] > 0 && <path d={`M${x},${T + ph} v${-(h - 4)} a4,4 0 0 1 4,-4 h${bw - 8} a4,4 0 0 1 4,4 v${h - 4} z`} className="lh-bar s1" />}
                  <text x={x + bw / 2} y={y - 6} className="lh-val" textAnchor="middle">{cnt[i]}</text>
                  <text x={L + i * cw + cw / 2} y={T + ph + 18} className="lh-ax" textAnchor="middle">{b.label}</text>
                  <text x={L + i * cw + cw / 2} y={T + ph + 32} className="lh-ax2" textAnchor="middle">{b.sub}</text>
                </g>
              );
            })}
          </svg>
          <TipBox tip={tip} />
        </div>
      )}
    </section>
  );
}
