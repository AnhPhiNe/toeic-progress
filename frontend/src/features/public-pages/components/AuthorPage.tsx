import { Soc } from '@/shared/ui/soc/Soc';

/** Public contact of the author (shown on /tac-gia; the author chose to publish it). */
export const AUTHOR_EMAIL = 'phina1011@gmail.com';

const PERKS = [
  ['📸', 'Chụp câu sai, Sóc giải thích bằng tiếng Việt dễ hiểu'],
  ['🧠', 'Nhắc ôn lại đúng lúc bạn sắp quên'],
  ['⛰️', 'Thấy rõ điểm mình đi lên mỗi đề'],
  ['💸', 'Miễn phí, dùng ngay không cần đăng ký']
] as const;

const STEPS = [
  ['Tháng 9/2026', 'Bản đầu tiên', 'Ghi điểm, sổ tay câu sai'],
  ['Tháng 10/2026', 'Sóc biết đọc ảnh câu sai', 'Chụp màn hình là có lời giải'],
  ['Tháng 11/2026', 'Khoác áo mới cho app', 'Hành trình điểm, ôn từ vựng'],
  ['Tháng 12/2026', 'Mở beta', 'Bạn đang ở đây 🎉']
] as const;

const ASK = [
  ['🙋', 'Có chỗ chưa hiểu', 'Không biết dùng tính năng nào, hay lời giải của Sóc chưa rõ, cứ hỏi. Câu hỏi nhỏ mấy cũng được.'],
  ['🐞', 'Gặp lỗi', 'App chạy sai, mất dữ liệu hay đọc ảnh nhầm, kể mình nghe là mình sửa ngay.'],
  ['💡', 'Có ý tưởng', 'Muốn app có thêm gì để học tốt hơn, mình rất muốn nghe. Nhiều tính năng hiện tại đến từ góp ý của người dùng.']
] as const;

/** /tac-gia (approved mockup design/previews/extras-v1): who made the app, why, and an open invitation to write. */
export function AuthorPage() {
  const mail = `mailto:${AUTHOR_EMAIL}`;
  return (
    <main className="au">
      <section className="au-hero">
        <div>
          <small className="au-kick">Người làm TOEIC Progress</small>
          <h1>Chào bạn, mình là <em>A.Fee</em></h1>
          <p>Mình cũng đang ôn TOEIC như bạn. App này ra đời vì mình muốn việc ôn câu sai bớt mệt, và vui hơn một chút.</p>
          <div className="au-links"><a className="rd-btn au-mail" href={mail}>✉ {AUTHOR_EMAIL}</a></div>
        </div>
        <figure className="au-photo">
          <span className="au-blob" aria-hidden="true" />
          <img src="/author.webp" alt="Ảnh đại diện của A.Fee" width={492} height={560} />
          <span className="au-soc" aria-hidden="true"><Soc state="hi" size={104} /></span>
          <span className="au-tag" aria-hidden="true">🎯 Đang ôn TOEIC 800+</span>
          <span className="au-tag au-tag--2" aria-hidden="true">☕ Hay trả lời tin nhắn</span>
          <figcaption>Ảnh minh họa: xiaojiujiu</figcaption>
        </figure>
      </section>

      <ul className="au-perks" aria-label="App giúp bạn">
        {PERKS.map(([icon, text]) => <li key={text}><b aria-hidden="true">{icon}</b><span>{text}</span></li>)}
      </ul>

      <section className="au-story">
        <div>
          <h2>Vì sao có app này</h2>
          <p>Hồi ôn TOEIC, mình làm đề rất chăm. Nhưng làm xong là quên luôn mình sai câu nào, sai vì sao. Lần sau gặp lại đúng cái bẫy đó, mình vẫn sai y như cũ.</p>
          <p>Mình thử chép câu sai ra vở: chép đề, chép đáp án, tra từng từ mới… mất cả buổi, được vài hôm là bỏ.</p>
          <p>Nên mình làm TOEIC Progress. Chụp màn hình câu sai là Sóc giải thích ngay vì sao đúng, vì sao sai. Từ nào chưa biết thì bấm một cái, sắp quên Sóc sẽ nhắc ôn lại. Mỗi lần làm đề, mình cũng thấy rõ điểm mình đi tới đâu.</p>
          <p>Mình dùng app này mỗi ngày để ôn thi. Nếu nó giúp được bạn dù chỉ một chút, mình vui lắm rồi.</p>
        </div>
        <div>
          <h2>Hành trình làm app</h2>
          <ol className="au-tl">
            {STEPS.map(([when, what, sub]) => <li key={when}><small>{when}</small><b>{what}</b><span>{sub}</span></li>)}
          </ol>
        </div>
      </section>

      <section className="au-ask">
        <h2>Bạn cứ nhắn mình nếu…</h2>
        <ul>{ASK.map(([icon, title, text]) => <li key={title}><b><span aria-hidden="true">{icon}</span> {title}</b><p>{text}</p></li>)}</ul>
      </section>

      <section className="au-cta">
        <div><h2>Nhắn cho mình nhé 👋</h2><p>Gửi về {AUTHOR_EMAIL}, mình đọc hết và thường trả lời trong 1–2 ngày.</p></div>
        <a className="rd-btn rd-btn--white" href={mail}>✉ Gửi email</a>
      </section>
    </main>
  );
}
