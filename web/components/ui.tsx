'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import type { Game, Template } from '@/lib/types';

export function Msg({ text, kind }: { text: string; kind?: 'ok' | 'err' }) {
  return <p className={'msg ' + (kind || '')} role="status">{text}</p>;
}

export function Loading({ text = 'Đang tải…' }: { text?: string }) {
  return <p className="muted">{text}</p>;
}

/** Hộp thoại dùng thẻ <dialog> gốc của trình duyệt */
export function Dialog({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal(); else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="dlg" onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
      {open && <div className="dlg-body">
        <button className="icon-btn" style={{ justifySelf: 'end', border: 0 }} onClick={onClose} aria-label="Đóng">×</button>
        {children}
      </div>}
    </dialog>
  );
}

export function RulesDialog({ game, template, open, onClose, extra }: { game: Game | null; template?: Template; open: boolean; onClose: () => void; extra?: React.ReactNode }) {
  return (
    <Dialog open={open} onClose={onClose}>
      {game && <>
        {extra}
        <h2 style={{ margin: 0 }}>Luật chơi: {game.title}</h2>
        <div className="row">
          {template && <span className="chip">{template.name}</span>}
          <span className="chip">{game.players}</span>
          <span className="chip">{game.duration}</span>
        </div>
        <ol>{(game.rules?.length ? game.rules : template?.default_rules || []).map((r, i) => <li key={i}>{r}</li>)}</ol>
        <div className="row" style={{ justifyContent: 'flex-end' }}><Link className="btn" href={`/play/${game.id}`}>Bắt đầu chơi</Link></div>
      </>}
    </Dialog>
  );
}

export function NotConfigured() {
  return (
    <div className="card">
      <h2>Chưa kết nối Supabase</h2>
      <p>Trên Vercel, vào Settings → Environment Variables và thêm <code>NEXT_PUBLIC_SUPABASE_URL</code> và <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (Publishable key), rồi deploy lại.</p>
    </div>
  );
}
