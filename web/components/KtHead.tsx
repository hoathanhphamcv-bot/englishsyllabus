'use client';
import { useEffect, useState } from 'react';
import type { Test } from '@/lib/kiemtra';
import { Icon } from './Icon';
import { PageHead, PhTab } from './PageHead';

/** Thanh đầu trang quản lý một bài kiểm tra: đường dẫn, tên, link cho học sinh, hai tab Soạn đề / Kết quả */
export function KtHead({ test, tab, right }: { test: Pick<Test, 'id' | 'title' | 'subtitle' | 'is_open'>; tab: 'de' | 'kq'; right?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(location.origin), []);
  const link = `${origin}/kiem-tra/${test.id}`;
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* bỏ qua */ } };
  return (
    <div className="kt-head">
      <PageHead
        crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Bài kiểm tra', href: '/soan/kiem-tra' }, { label: test.title || 'Bài kiểm tra' }]}
        title={test.title || 'Bài kiểm tra'} icon="aplus" tone="#b7791f"
        sub={<>{test.subtitle && <span className="kt-ph-sub">{test.subtitle}</span>}<span className={'chip ' + (test.is_open ? 'ok' : 'warn')}>{test.is_open ? 'Đang mở' : 'Đã đóng'}</span></>}
        right={right}
        tabs={<>
          <PhTab href={`/soan/kiem-tra/${test.id}`} on={tab === 'de'} icon="edit">Soạn đề</PhTab>
          <PhTab href={`/soan/kiem-tra/${test.id}/ket-qua`} on={tab === 'kq'} icon="quiz">Kết quả</PhTab>
        </>}
      />
      <div className="kt-linkbar">
        <span className="kt-link"><Icon name="share" size={15} /><code>{link}</code></span>
        <button className="btn ghost small" onClick={copy}><Icon name={copied ? 'check' : 'copy'} size={14} />{copied ? 'Đã chép' : 'Chép link học sinh'}</button>
        <a className="btn ghost small" href={`/kiem-tra/${test.id}`} target="_blank" rel="noreferrer"><Icon name="eye" size={14} />Xem như học sinh</a>
      </div>
    </div>
  );
}
