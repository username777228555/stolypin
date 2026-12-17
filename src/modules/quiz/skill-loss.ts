import type { Question } from '$lib/core/content/schema';
import { SKILLS, type Skill } from '$lib/core/mastery';
type DiagnosticQuestion = Pick<Question, 'type' | 'points'> & { skill?: Skill };

export interface SkillLoss {
  skill: Skill;
  lost: number;
  possible: number;
}

function knownSkill(q: DiagnosticQuestion): Skill | undefined {
  // A format is not a tag: an open response may ask for a fact, a match can be about anything.
  if (q.skill && (SKILLS as readonly string[]).includes(q.skill)) return q.skill;
  if (q.type === 'year') return 'dates';
  return undefined;
}

/** Decompose the visible practice score, not the original organizer's points or a ranking. */
export function skillLoss(questions: readonly DiagnosticQuestion[], scores: readonly (number | undefined)[]) {
  const sums = new Map<Skill, SkillLoss>();
  let total = 0;
  let untagged = 0;
  let unanswered = 0;
  let openSelfChecked = 0;
  questions.forEach((q, i) => {
    const score = scores[i];
    if (typeof score !== 'number' || !Number.isFinite(score)) {
      unanswered++;
      total++;
      return; // A skipped item does not diagnose any particular skill.
    }
    const lost = 1 - Math.min(1, Math.max(0, score));
    total += lost;
    if (q.type === 'open') openSelfChecked++;
    const skill = knownSkill(q);
    if (!skill) {
      untagged += lost;
      return;
    }
    const row = sums.get(skill) ?? { skill, lost: 0, possible: 0 };
    row.lost += lost;
    row.possible++;
    sums.set(skill, row);
  });
  const rows = [...sums.values()].filter((r) => r.lost > Number.EPSILON)
    .sort((a, b) => b.lost - a.lost || SKILLS.indexOf(a.skill) - SKILLS.indexOf(b.skill));
  return { rows, total, untagged, unanswered, openSelfChecked };
}
