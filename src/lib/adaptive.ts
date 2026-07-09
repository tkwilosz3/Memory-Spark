export interface AdaptiveState {
  optionCount: number; // 2..4
  consecutiveCorrect: number;
}

export const initialAdaptive = (): AdaptiveState => ({ optionCount: 2, consecutiveCorrect: 0 });

export function nextAdaptive(s: AdaptiveState, correctFirstTry: boolean): AdaptiveState {
  if (!correctFirstTry) {
    return { optionCount: Math.max(2, s.optionCount - 1), consecutiveCorrect: 0 };
  }
  const streak = s.consecutiveCorrect + 1;
  if (streak >= 2) {
    return { optionCount: Math.min(4, s.optionCount + 1), consecutiveCorrect: 0 };
  }
  return { optionCount: s.optionCount, consecutiveCorrect: streak };
}
