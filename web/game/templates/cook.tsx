'use client';
import type { TemplateDef } from '../core';

/** Thi nấu ăn có giao diện riêng (game/cook/CookGame.tsx); trang chơi mở thẳng CookGame nên Board này chỉ là dự phòng. */
function Board() {
  return <p className="empty">Mở trò Thi nấu ăn từ trang chơi.</p>;
}

export const cook: TemplateDef = {
  key: 'cook', name: 'Thi nấu ăn', source: 'vocab', minItems: 4, teamsMin: 2, teamsMax: 4, usesTimer: false, Board,
  description: 'Các đội trả lời câu hỏi từ vựng để giành nguyên liệu; đủ 4 nguyên liệu là nấu xong một món phục vụ khách. Có thêm tab Flashcard để ôn từ.',
  rules: [
    'Chọn 2–4 đội, số câu mỗi đội và thời gian trả lời, rồi bấm “Bắt đầu nấu!”.',
    'Các đội lần lượt trả lời câu trắc nghiệm A–D: xem ảnh/video đoán hành động, điền từ vào câu, chọn nghĩa hoặc chọn từ tiếng Anh.',
    'Trả lời đúng: lấy 1 nguyên liệu vào đĩa. Đủ 4 nguyên liệu: hoàn thành một món và phục vụ khách.',
    'Hết lượt, đội nấu được nhiều món nhất thắng (bằng món thì so số nguyên liệu).',
  ],
};
