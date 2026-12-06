-- Từ vựng Unit 5 (20 từ) cho bài lop8-unit05, để các trò chơi từ vựng có đủ 15–20 câu.
-- Chỉ thêm khi bài chưa có từ vựng.
insert into public.vocab_items (lesson_id, position, word, pos, ipa, meaning_vi, example)
select 'lop8-unit05', v.position, v.word, v.pos, v.ipa, v.meaning_vi, v.example
from (values
  (1, 'ancestral altar', 'n. phr.', '/ænˈses.trəl ˈɔːl.tər/', 'bàn thờ tổ tiên', 'Nam put the offerings on the ancestral altar.'),
  (2, 'light incense', 'v. phr.', '/ˌlaɪt ˈɪnsens/', 'thắp hương', 'We light incense on the first day of Tet.'),
  (3, 'longevity', 'n.', '/lɑːnˈdʒevəti/', 'sự trường thọ', 'We wish our grandparents longevity.'),
  (4, 'offerings', 'n. pl.', '/ˈɔːfərɪŋz/', 'lễ vật, đồ cúng', 'They prepared fruit as offerings.'),
  (5, 'commemorate', 'v.', '/kəˈmeməˌreɪt/', 'tưởng nhớ', 'The festival commemorates the village founders.'),
  (6, 'table manners', 'n. phr.', '/ˈteɪbəl ˌmænərz/', 'phép lịch sự trên bàn ăn', 'Children should learn good table manners.'),
  (7, 'good fortune', 'n. phr.', '/ˌɡʊd ˈfɔːrtʃən/', 'vận may', 'Peach blossoms symbolise good fortune.'),
  (8, 'companion', 'n.', '/kəmˈpænjən/', 'bạn đồng hành', 'My grandfather is a wonderful companion.'),
  (9, 'ornament', 'n.', '/ˈɔːrnəmənt/', 'đồ trang trí', 'The villagers decorated the communal house with colourful ornaments.'),
  (10, 'ornamental tree', 'n. phr.', '/ˌɔːrnəˈmentl triː/', 'cây cảnh', 'Kumquat trees are popular ornamental trees at Tet.'),
  (11, 'ritual', 'n.', '/ˈrɪtʃuəl/', 'nghi thức, nghi lễ', 'Lighting incense is an important ritual.'),
  (12, 'family bond', 'n. phr.', '/ˈfæməli bɑːnd/', 'tình cảm gia đình', 'Spending time together strengthens family bonds.'),
  (13, 'chase away', 'phr. v.', '/tʃeɪs əˈweɪ/', 'xua đuổi', 'Some decorations are believed to chase away bad luck.'),
  (14, 'impression', 'n.', '/ɪmˈpreʃn/', 'ấn tượng', 'The opening ceremony left a lasting impression on everyone.'),
  (15, 'admire', 'v.', '/ədˈmaɪər/', 'ngắm nhìn, chiêm ngưỡng', 'Visitors like admiring the blooming flowers.'),
  (16, 'release', 'v.', '/rɪˈliːs/', 'thả, phóng sinh', 'People release fish into rivers as an act of kindness.'),
  (17, 'effortlessly', 'adv.', '/ˈefərtləsli/', 'một cách dễ dàng', 'The dancer performed the movements effortlessly.'),
  (18, 'blooming flower', 'n. phr.', '/ˈbluːmɪŋ ˈflaʊər/', 'hoa đang nở', 'Families display blooming flowers in their homes.'),
  (19, 'opening ceremony', 'n. phr.', '/ˈoʊpənɪŋ ˈserəmoʊni/', 'lễ khai mạc', 'The opening ceremony was very impressive.'),
  (20, 'preserve', 'v.', '/prɪˈzɜːrv/', 'bảo tồn, gìn giữ', 'Festivals help preserve cultural heritage.')
) as v(position, word, pos, ipa, meaning_vi, example)
where not exists (select 1 from public.vocab_items where lesson_id = 'lop8-unit05');

select count(*) as vocab from public.vocab_items where lesson_id = 'lop8-unit05';
