/** The sender named on a "From:" line, without an e-mail address. */
export function passageSender(text: string): string | null {
  const m = text.match(/^[ \t]*From:[ \t]*([^\r\n]+)/im);
  const name = m?.[1].replace(/<[^>]*>|\S+@\S+/g, '').replace(/[\s,;]+$/, '').trim();
  return name || null;
}
