'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { sb } from '@/lib/supabase';
import type { Game } from '@/lib/types';
import { Dialog, Msg } from './ui';
import { Icon } from './Icon';

/** Mã QR dạng SVG cho một đường link */
export function QR({ text }: { text: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => { QRCode.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#2a0c10', light: '#ffffff' } }).then(setSvg).catch(() => setSvg('')); }, [text]);
  return <div className="qr" role="img" aria-label="Mã QR mở link tự luyện" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Hộp chia sẻ: bật/tắt link tự luyện, hiện link + QR để học sinh quét */
export function ShareDialog({ game, open, onClose, onChanged }: { game: Game | null; open: boolean; onClose: () => void; onChanged?: () => void }) {
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState<{ t: string; k?: 'ok' | 'err' }>({ t: '' });
  const [copied, setCopied] = useState(false);
  useEffect(() => { setOn(!!game?.practice); setMsg({ t: '' }); setCopied(false); }, [game]);
  if (!game) return <Dialog open={false} onClose={onClose}>{null}</Dialog>;
  const url = typeof window !== 'undefined' ? `${location.origin}/luyen/${game.id}` : `/luyen/${game.id}`;
  const toggle = async (v: boolean) => {
    setOn(v); setMsg({ t: 'Đang lưu…' });
    const { error } = await sb.from('games').update({ practice: v }).eq('id', game.id);
    if (error) { setOn(!v); setMsg({ t: 'Không lưu được: ' + error.message, k: 'err' }); return; }
    setMsg({ t: v ? 'Đã bật link tự luyện.' : 'Đã tắt link tự luyện.', k: 'ok' }); onChanged?.();
  };
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* trình duyệt chặn */ } };
  return (
    <Dialog open={open} onClose={onClose}>
      <h2 style={{ margin: 0 }}>Chia sẻ để tự luyện</h2>
      <p className="muted" style={{ margin: 0 }}>Học sinh mở link hoặc quét mã QR, làm lần lượt từng câu trắc nghiệm trên điện thoại, xem giải thích và điểm cuối bài. Không cần đăng nhập.</p>
      <label className="row" style={{ fontWeight: 700 }}><input type="checkbox" checked={on} onChange={e => toggle(e.target.checked)} />Cho phép tự luyện “{game.title}”</label>
      <Msg text={msg.t} kind={msg.k} />
      {on ? <div className="share-box">
        <QR text={url} />
        <div className="stack">
          <div className="copy-field"><input className="in" readOnly value={url} onFocus={e => e.target.select()} aria-label="Link tự luyện" />
            <button className="btn ghost" onClick={copy}><Icon name={copied ? 'check' : 'copy'} size={18} />{copied ? 'Đã chép' : 'Chép'}</button></div>
          <a className="btn" href={url} target="_blank" rel="noreferrer"><Icon name="phone" size={18} />Mở thử</a>
          <span className="small muted">Mẹo: chiếu mã QR lên màn hình cuối tiết để cả lớp quét.</span>
        </div>
      </div> : <p className="empty" style={{ margin: 0 }}>Bật ô trên để tạo link và mã QR.</p>}
    </Dialog>
  );
}
