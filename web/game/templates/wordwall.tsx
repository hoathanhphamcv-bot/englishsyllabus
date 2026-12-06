'use client';
import type { BoardProps, TemplateDef } from '../core';

/* Wordwall: trò chơi do giáo viên tạo trên wordwall.net, nhúng vào bài bằng mã nhúng (iframe).
   Không dùng nội dung của bài; trang chơi mở thẳng khung nhúng (xem settings.url). */
function Board(_: BoardProps) {
  return <p className="g-left">Trò chơi Wordwall mở trong khung nhúng. Hãy dán mã nhúng Wordwall khi tạo trò chơi trong bài.</p>;
}

export const wordwall: TemplateDef = {
  key: 'wordwall', name: 'Wordwall', source: 'questions', kinds: [], minItems: 0, teamsMin: 0, teamsMax: 0, usesTimer: false, Board,
  description: 'Nhúng một hoạt động có sẵn trên wordwall.net vào bài học: dán mã nhúng là chơi được ngay trên máy chiếu và điện thoại.',
  rules: ['Giáo viên tạo hoạt động trên wordwall.net, bấm Share → Embed → IFrame → Copy.', 'Trong bài: Tạo trò chơi → chọn Wordwall → dán mã nhúng → Lưu.', 'Kết quả chơi do Wordwall ghi nhận; app không chấm điểm trò này.'],
};
