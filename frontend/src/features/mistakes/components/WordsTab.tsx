import { useMemo, useState } from 'react';
import type { MistakeEntry } from '@/shared/types';
import { learningWords, wordStates } from '@/features/mistakes/lib/vocabReview';
import { wordKey } from '@/features/mistakes/lib/savedWords';
import './word-review.css';

type Filter = 'due' | 'learning' | 'known';
const ddmm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/**
 * Sổ tay · Từ vựng (design/previews/vocab-loop ⑥): words due first, filters by state, one button to review the due
 * words, and each row opens the card it came from.
 */
export function WordsTab({ mistakes, today, onReview, onOpenCard }: {
  mistakes: readonly MistakeEntry[]; today: string; onReview: () => void; onOpenCard: (cardId: string) => void;
}) {
  const learning = useMemo(() => learningWords(mistakes, today), [mistakes, today]);
  const known = useMemo(() => {
    const states = wordStates(mistakes);
    const rows: Array<{ key: string; word: string; meaning: string; cardId: string }> = [];
    for (const m of mistakes) {
      if (m.deletedAt) continue;
      for (const item of m.wordReviews ?? []) {
        if (!item.known || states.get(item.word) !== 'known' || rows.some(row => row.key === item.word)) continue;
        const row = m.explanation?.words?.find(value => wordKey(value.word) === item.word);
        rows.push({ key: item.word, word: row?.word ?? item.word, meaning: row?.meaning ?? '', cardId: m.id });
      }
    }
    return rows;
  }, [mistakes]);
  const due = learning.filter(item => item.next <= today);
  const [filter, setFilter] = useState<Filter>(due.length ? 'due' : 'learning');
  const rows = filter === 'due' ? due : filter === 'learning' ? learning : [];
  const label = (next: string) => next < today ? { text: 'sắp quên', tone: 'is-late' } : next === today ? { text: 'hôm nay', tone: 'is-due' } : { text: ddmm(next), tone: '' };

  return (
    <section className="wt" aria-label="Từ vựng">
      <div className="wt-filters" role="group" aria-label="Lọc từ">
        <button type="button" aria-pressed={filter === 'due'} onClick={() => setFilter('due')}>Đến hạn <em>{due.length}</em></button>
        <button type="button" aria-pressed={filter === 'learning'} onClick={() => setFilter('learning')}>Đang ôn <em>{learning.length}</em></button>
        <button type="button" aria-pressed={filter === 'known'} onClick={() => setFilter('known')}>Đã biết <em>{known.length}</em></button>
      </div>
      {filter === 'known' ? (
        known.length ? <ul className="wt-list">{known.map(item => (
          <li key={item.key}><button type="button" onClick={() => onOpenCard(item.cardId)}><b lang="en">{item.word}</b>{item.meaning && <i>{item.meaning}</i>}<em className="is-known">đã biết</em></button></li>
        ))}</ul> : <p className="wt-empty">Chưa có từ nào bạn đánh dấu “Biết rồi”.</p>
      ) : rows.length ? (
        <ul className="wt-list">{rows.map(item => {
          const tag = label(item.next);
          return <li key={item.key}><button type="button" onClick={() => onOpenCard(item.cardId)}><b lang="en">{item.word}</b>{item.meaning && <i>{item.meaning}</i>}<em className={tag.tone}>{tag.text}</em></button></li>;
        })}</ul>
      ) : (
        <p className="wt-empty">{filter === 'due' ? 'Hôm nay không còn từ nào đến hạn.' : 'Bấm “Chưa biết” ở từ trong thẻ câu sai để đưa vào ôn.'}</p>
      )}
      {due.length > 0 && <button type="button" className="rd-btn rd-btn--violet wt-go" onClick={onReview}>Ôn {due.length} từ đến hạn</button>}
    </section>
  );
}
