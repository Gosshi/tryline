UPDATE public.competitions
SET name_ja = 'シックス・ネーションズ'
WHERE family = 'six-nations'
  AND name_ja IS DISTINCT FROM 'シックス・ネーションズ';

UPDATE public.competition_guides
SET guide_ja = replace(guide_ja, 'シックス・ネイションズ', 'シックス・ネーションズ')
WHERE guide_ja LIKE '%シックス・ネイションズ%';
