-- Lớp 7 · Unit 5: Food and drink — Cooking verbs (từ file flashcard của giáo viên)
-- Chạy một lần trong Supabase → SQL Editor. Không xóa dữ liệu cũ; chạy lại không bị trùng.

insert into public.lessons (id, grade, unit, title, summary, skills, keywords, topic_tags, published, grade_id)
select 'lop7-unit05', 7, 5, 'Food and drink', 'Cooking verbs: 28 động từ nấu ăn và 5 cụm từ việc bếp, có ảnh minh họa.',
  array['Từ vựng'], 'cooking verbs nấu ăn food drink peel chop slice boil fry bake recipe', array['cooking','food'], true,
  (select id from public.grades where name = 'Lớp 7' limit 1)
where not exists (select 1 from public.lessons where id = 'lop7-unit05');

insert into public.vocab_items (lesson_id, position, word, pos, ipa, meaning_vi, example, image_url)
select 'lop7-unit05', v.* from (values
  (1, 'Peel', 'v', '/piːl/', 'Gọt vỏ, bóc vỏ', 'Use a peeler to peel the potatoes.', '/media/lop7-unit05/peel.webp'),
  (2, 'Chop', 'v', '/tʃɒp/', 'Chặt, băm hoặc thái thành miếng', '', '/media/lop7-unit05/chop.webp'),
  (3, 'Dice', 'v', '/daɪs/', 'Thái hạt lựu', 'Dice the onion into small cubes.', '/media/lop7-unit05/dice.webp'),
  (4, 'Slice', 'v', '/slaɪs/', 'Thái thành lát', 'Slice the tomatoes into thin pieces.', '/media/lop7-unit05/slice.webp'),
  (5, 'Grate', 'v', '/ɡreɪt/', 'Bào, nạo thành sợi hoặc vụn nhỏ', 'Use a grater to grate the cheese.', '/media/lop7-unit05/grate.webp'),
  (6, 'Grind', 'v', '/ɡraɪnd/', 'Xay, nghiền nhỏ', 'Grind the coffee beans into powder.', '/media/lop7-unit05/grind.webp'),
  (7, 'Squeeze', 'v', '/skwiːz/', 'Bóp, vắt lấy nước', 'Squeeze the lemon to get the juice.', '/media/lop7-unit05/squeeze.webp'),
  (8, 'Break an egg', 'v phr.', '/breɪk ən eɡ/', 'Đập trứng cho vỡ vỏ', 'Break an egg into the bowl.', '/media/lop7-unit05/break.webp'),
  (9, 'Beat an egg', 'v phr.', '/biːt ən eɡ/', 'Đánh tan trứng', '', '/media/lop7-unit05/beat.webp'),
  (10, 'Add (salt/sugar...)', 'v', '/æd/', 'Cho thêm nguyên liệu hoặc gia vị (muối/đường...)', '', '/media/lop7-unit05/add.webp'),
  (11, 'Sprinkle', 'v', '/ˈsprɪŋkəl/', 'Rắc đều', 'Sprinkle some cheese over the omelette.', '/media/lop7-unit05/sprinkle.webp'),
  (12, 'Pour … into …', 'v phr.', '/pɔːr … ˈɪntuː …/', 'Rót, đổ (chất lỏng) vào', 'Pour the milk into a glass.', '/media/lop7-unit05/pour.webp'),
  (13, 'Mix', 'v', '/mɪks/', 'Trộn các nguyên liệu với nhau', '', '/media/lop7-unit05/mix.webp'),
  (14, 'Stir', 'v', '/stɜː/', 'Khuấy, đảo thức ăn khi nấu', 'Stir the soup so that it does not burn.', '/media/lop7-unit05/stir.webp'),
  (15, 'Fold', 'v', '/fəʊld/', 'Gấp, gập lại', 'Fold the omelette in half and serve it hot.', '/media/lop7-unit05/fold.webp'),
  (16, 'Spread', 'v', '/spred/', 'Phết, dàn đều lên bề mặt', 'Spread the jam on the bread.', '/media/lop7-unit05/spread.webp'),
  (17, 'Dip', 'v', '/dɪp/', 'Nhúng, chấm vào chất lỏng hoặc nước xốt', 'Dip each roll in the sauce before you take a bite.', '/media/lop7-unit05/dip.webp'),
  (18, 'Roll', 'v', '/rəʊl/', 'Cuộn, lăn hoặc vo tròn', 'Roll the rice paper up tightly to keep the filling inside.', '/media/lop7-unit05/roll.webp'),
  (19, 'Heat', 'v, n', '/hiːt/', '(v) Làm nóng, đun nóng · (n) Nhiệt, sức nóng', 'Heat a frying pan on the stove.', '/media/lop7-unit05/heat.webp'),
  (20, 'Melt', 'v', '/melt/', 'Tan chảy, làm tan chảy', 'Melt the butter in a hot pan until it is liquid.', '/media/lop7-unit05/melt.webp'),
  (21, 'Boil', 'v', '/bɔɪl/', 'Đun sôi chất lỏng, luộc thực phẩm', 'Boil the water. When it bubbles, add the noodles.', '/media/lop7-unit05/boil.webp'),
  (22, 'Simmer', 'v', '/ˈsɪmə/', 'Đun nhỏ lửa để sôi lăn tăn', 'Simmer the soup gently on low heat so it bubbles slowly.', '/media/lop7-unit05/simmer.webp'),
  (23, 'Stew', 'v, n', '/stjuː/', '(v) Hầm · (n) Món hầm', '', ''),
  (24, 'Steam', 'v', '/stiːm/', 'Hấp chín bằng hơi nước', 'Steam the vegetables over hot water.', '/media/lop7-unit05/steam.webp'),
  (25, 'Fry', 'v', '/fraɪ/', 'Rán, chiên trong dầu hoặc mỡ', 'Fry the fish in hot oil.', '/media/lop7-unit05/fry.webp'),
  (26, 'Grill', 'v', '/ɡrɪl/', 'Nướng trên vỉ', 'Grill the meat on the barbecue.', '/media/lop7-unit05/grill.webp'),
  (27, 'Roast', 'v', '/rəʊst/', 'Quay, nướng trong lò', '', '/media/lop7-unit05/roast.webp'),
  (28, 'Bake', 'v', '/beɪk/', 'Nướng trong lò, thường dùng cho bánh mì, bánh ngọt', 'Bake the cake in the oven for 30 minutes.', '/media/lop7-unit05/bake.webp'),
  (29, 'Do the cooking', 'v phr.', '/duː ðə ˈkʊkɪŋ/', 'Nấu ăn, đảm nhiệm việc nấu nướng', 'Mum is tired tonight, so I will do the cooking.', ''),
  (30, 'Follow a recipe', 'v phr.', '/ˈfɒləʊ ə ˈresəpi/', 'Làm theo công thức nấu ăn', 'I don’t know how to make pho, so I will follow a recipe from the cookbook.', ''),
  (31, 'Taste sth = Have a taste of sth', 'v phr.', '/teɪst/ · /hæv ə ˈteɪst əv/', 'Nếm thử món gì', 'The pancakes look great! Let me have a taste of one.', '/media/lop7-unit05/taste.webp'),
  (32, 'Clear the table', 'v phr.', '/klɪə ðə ˈteɪbəl/', 'Thu dọn bát đĩa và đồ ăn khỏi bàn sau bữa ăn', 'We finished dinner. Please clear the table and put the plates in the sink.', ''),
  (33, 'Do the washing-up', 'v phr.', '/duː ðə ˌwɒʃɪŋ ˈʌp/', 'Rửa bát đĩa sau khi ăn', 'The plates are dirty. Let’s do the washing-up.', '')
) as v(position, word, pos, ipa, meaning_vi, example, image_url)
where not exists (select 1 from public.vocab_items where lesson_id = 'lop7-unit05');

insert into public.questions (lesson_id, position, kind, category, points, prompt, options, answer, explanation)
select 'lop7-unit05', v.position, 'mcq', v.category, v.points, v.prompt, v.options, v.answer, v.explanation from (values
  (1, 'ctx', 100, 'Use a peeler to ______ the potatoes.', array['fold','beat','dip','peel'], 3, 'Peel /piːl/ (v): Gọt vỏ, bóc vỏ.'),
  (2, 'ctx', 200, 'Use a grater to ______ the cheese.', array['chop','boil','grate','stir'], 2, 'Grate /ɡreɪt/ (v): Bào, nạo thành sợi hoặc vụn nhỏ.'),
  (3, 'ctx', 100, '______ an egg into the bowl.', array['Sprinkle','Dip','Dice','Break'], 3, 'Break an egg /breɪk ən eɡ/ (v phr.): Đập trứng cho vỡ vỏ.'),
  (4, 'ctx', 200, '______ the omelette in half and serve it hot.', array['Grind','Fold','Stew','Dice'], 1, 'Fold /fəʊld/ (v): Gấp, gập lại.'),
  (5, 'ctx', 200, '______ some cheese over the omelette.', array['Chop','Stir','Sprinkle','Boil'], 2, 'Sprinkle /ˈsprɪŋkəl/ (v): Rắc đều.'),
  (6, 'ctx', 200, '______ each roll in the sauce before you take a bite.', array['Grate','Add','Stir','Dip'], 3, 'Dip /dɪp/ (v): Nhúng, chấm vào chất lỏng hoặc nước xốt.'),
  (7, 'ctx', 200, '______ the rice paper up tightly to keep the filling inside.', array['Melt','Grind','Steam','Roll'], 3, 'Roll /rəʊl/ (v): Cuộn, lăn hoặc vo tròn.'),
  (8, 'ctx', 200, '______ the butter in a hot pan until it is liquid.', array['Pour','Roll','Slice','Melt'], 3, 'Melt /melt/ (v): Tan chảy, làm tan chảy.'),
  (9, 'ctx', 100, '______ the water. When it bubbles, add the noodles.', array['Boil','Squeeze','Fry','Spread'], 0, 'Boil /bɔɪl/ (v): Đun sôi chất lỏng, luộc thực phẩm.'),
  (10, 'ctx', 100, '______ the tomatoes into thin pieces.', array['Steam','Dip','Slice','Melt'], 2, 'Slice /slaɪs/ (v): Thái thành lát.'),
  (11, 'ctx', 200, '______ the onion into small cubes.', array['Dice','Roast','Squeeze','Pour'], 0, 'Dice /daɪs/ (v): Thái hạt lựu.'),
  (12, 'ctx', 200, '______ the soup gently on low heat so it bubbles slowly.', array['Fold','Sprinkle','Add','Simmer'], 3, 'Simmer /ˈsɪmə/ (v): Đun nhỏ lửa để sôi lăn tăn.'),
  (13, 'ctx', 200, '______ the cake in the oven for 30 minutes.', array['Sprinkle','Bake','Grind','Grate'], 1, 'Bake /beɪk/ (v): Nướng trong lò, thường dùng cho bánh mì, bánh ngọt.'),
  (14, 'ctx', 200, '______ the lemon to get the juice.', array['Squeeze','Grill','Stew','Dice'], 0, 'Squeeze /skwiːz/ (v): Bóp, vắt lấy nước.'),
  (15, 'ctx', 200, '______ the coffee beans into powder.', array['Simmer','Roll','Grind','Boil'], 2, 'Grind /ɡraɪnd/ (v): Xay, nghiền nhỏ.'),
  (16, 'ctx', 200, '______ the soup so that it does not burn.', array['Melt','Sprinkle','Roast','Stir'], 3, 'Stir /stɜː/ (v): Khuấy, đảo thức ăn khi nấu.'),
  (17, 'ctx', 200, '______ the jam on the bread.', array['Spread','Boil','Stew','Steam'], 0, 'Spread /spred/ (v): Phết, dàn đều lên bề mặt.'),
  (18, 'ctx', 100, '______ the fish in hot oil.', array['Pour','Fry','Simmer','Peel'], 1, 'Fry /fraɪ/ (v): Rán, chiên trong dầu hoặc mỡ.'),
  (19, 'ctx', 200, '______ the vegetables over hot water.', array['Slice','Fry','Spread','Steam'], 3, 'Steam /stiːm/ (v): Hấp chín bằng hơi nước.'),
  (20, 'ctx', 200, '______ the meat on the barbecue.', array['Grill','Steam','Grate','Break'], 0, 'Grill /ɡrɪl/ (v): Nướng trên vỉ.'),
  (21, 'ctx', 200, '______ a frying pan on the stove.', array['Heat','Dice','Grind','Fold'], 0, 'Heat /hiːt/ (v, n): (v) Làm nóng, đun nóng · (n) Nhiệt, sức nóng.'),
  (22, 'ctx', 100, '______ the milk into a glass.', array['Pour','Grate','Melt','Spread'], 0, 'Pour … into … /pɔːr … ˈɪntuː …/ (v phr.): Rót, đổ (chất lỏng) vào.'),
  (23, 'ctx', 300, 'Mum is tired tonight, so I will ______.', array['have a taste of','do the washing-up','do the cooking','clear the table'], 2, 'Do the cooking (v phr.): Nấu ăn, đảm nhiệm việc nấu nướng.'),
  (24, 'ctx', 300, 'I don’t know how to make pho, so I will ______ from the cookbook.', array['do the cooking','clear the table','follow a recipe','have a taste of'], 2, 'Follow a recipe (v phr.): Làm theo công thức nấu ăn.'),
  (25, 'ctx', 300, 'The pancakes look great! Let me ______ one.', array['do the washing-up','follow a recipe','clear the table','have a taste of'], 3, 'Taste sth = Have a taste of sth (v phr.): Nếm thử món gì.'),
  (26, 'ctx', 300, 'We finished dinner. Please ______ and put the plates in the sink.', array['follow a recipe','clear the table','do the washing-up','have a taste of'], 1, 'Clear the table (v phr.): Thu dọn bát đĩa và đồ ăn khỏi bàn sau bữa ăn.'),
  (27, 'ctx', 300, 'The plates are dirty. Let’s ______.', array['do the washing-up','have a taste of','clear the table','follow a recipe'], 0, 'Do the washing-up (v phr.): Rửa bát đĩa sau khi ăn.')
) as v(position, category, points, prompt, options, answer, explanation)
where not exists (select 1 from public.questions where lesson_id = 'lop7-unit05');

insert into public.games (lesson_id, template_key, title, rules, settings, item_filter, players, duration, is_favorite)
select 'lop7-unit05', v.t, v.title, '{}', v.s, v.f, v.p, v.d, v.fav from (values
  ('flashcard', 'Flashcard: Cooking verbs', '{"count":15}'::jsonb, '{}'::jsonb, 'Cả lớp', '10–15 phút', false),
  ('matching', 'Ghép cặp: Cooking verbs', '{"count":15}'::jsonb, '{}'::jsonb, '2–4 đội', '10–15 phút', false),
  ('hangman', 'Đoán từ: Cooking verbs', '{"count":15}'::jsonb, '{}'::jsonb, '2–4 đội', '10–15 phút', false),
  ('quiz', 'Quiz show: Cooking verbs', '{"time":20,"count":15}'::jsonb, '{"kinds":["mcq"]}'::jsonb, '2–4 đội', '10–15 phút', false),
  ('lixi', 'Săn Lì Xì: Cooking verbs', '{"time":20}'::jsonb, '{"kinds":["mcq"]}'::jsonb, '2 đội', '15–30 phút', true),
  ('wheel', 'Vòng quay: Cooking verbs', '{"time":20,"count":15}'::jsonb, '{"kinds":["mcq"]}'::jsonb, '2–4 đội', '10–15 phút', false)
) as v(t, title, s, f, p, d, fav)
where not exists (select 1 from public.games where lesson_id = 'lop7-unit05');

select (select count(*) from public.vocab_items where lesson_id='lop7-unit05') as vocab,
  (select count(*) from public.questions where lesson_id='lop7-unit05') as questions,
  (select count(*) from public.games where lesson_id='lop7-unit05') as games,
  (select grade_id is not null from public.lessons where id='lop7-unit05') as has_grade;
