// 이름 뒤 조사를 받침에 맞춘다. 한글이 아니면 받침 없는 쪽(와/가)을 쓴다.
type Pair = '와' | '가';
const PAIRS: Record<Pair, [string, string]> = { 와: ['과', '와'], 가: ['이', '가'] };

function hasBatchim(word: string): boolean {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return false;
  return code % 28 !== 0;
}

/** josa('지민', '와') → '지민과', josa('연경', '가') → '연경이' */
export function josa(word: string, particle: Pair): string {
  const [withB, withoutB] = PAIRS[particle];
  return word + (hasBatchim(word) ? withB : withoutB);
}
