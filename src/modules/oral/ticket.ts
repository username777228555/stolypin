import type { OralTopic } from './topics';

export interface OralTicket {
  topic: OralTopic;
  timed: boolean;
  href: string;
}

/** Select an intact authored source + task. The proposal has no persistence or clock. */
export function proposeOralTicket(
  topics: readonly OralTopic[],
  timed: boolean,
  previousId?: string,
  draw = Math.random,
): OralTicket | undefined {
  const alternatives = topics.filter((topic) => topic.id !== previousId);
  const pool = alternatives.length ? alternatives : topics;
  if (!pool.length) return undefined;
  const index = Math.floor(draw() * pool.length);
  const topic = pool[index] ?? pool[0]!;
  return { topic, timed, href: '/practice/oral/' + topic.id + (timed ? '?time=1' : '') };
}
