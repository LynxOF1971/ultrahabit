// An icon and a colour for each habit, picked from its name, so "Drink water" gets a
// sky-blue drop and "Gym" a pink dumbbell. Nothing is stored: rename a habit and its
// look follows. No red or orange here — those mean streaks, timers and urgency.

const LOOKS = [
  { words: ['water', 'drink', 'hydrat'], color: '#6cb8ff', icon: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>' },
  { words: ['sleep', 'bed', 'nap', 'rest'], color: '#e9eeec', icon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>' },
  { words: ['gym', 'workout', 'lift', 'weight', 'train', 'muscle', 'push', 'pull'], color: '#ff9ed2', icon: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>' },
  { words: ['study', 'learn', 'homework', 'class', 'exam', 'course', 'revise'], color: '#b9a4ff', icon: '<path d="M2.5 9L12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3V11M21.5 9v5"/>' },
  { words: ['read', 'book', 'page', 'quran', 'bible'], color: '#9fb4ff', icon: '<path d="M3 5.5C5.5 4.5 8.5 4.5 12 6.5c3.5-2 6.5-2 9-1v13c-2.5-1-5.5-1-9 1-3.5-2-6.5-2-9-1z"/><path d="M12 6.5v13"/>' },
  { words: ['walk', 'step', 'run', 'jog', 'cardio', 'cycl', 'bike', 'swim'], color: '#5ee6a8', icon: '<path d="M8.5 20.5c-2 0-3-1.5-3-3.5s1-4.5 2.5-4.5 2 1.5 2 3.5-.5 4.5-1.5 4.5zM15.5 13c-1 0-1.5-3-1.5-5s1-3.5 2.5-3.5 2.5 2.5 2.5 4.5-2.5 4-3.5 4z"/><path d="M5.8 17.5h4M14.2 9.5h4"/>' },
  { words: ['meditat', 'pray', 'salah', 'namaz', 'mindful', 'breath', 'calm'], color: '#5fd4d4', icon: '<path d="M12 20c-4 0-8-2-8-6 3 0 6 1.5 8 4 2-2.5 5-4 8-4 0 4-4 6-8 6z"/><path d="M12 18c-1.8-2.2-2.5-4.5-2.5-7 0-2 1-4 2.5-6 1.5 2 2.5 4 2.5 6 0 2.5-.7 4.8-2.5 7z"/>' },
  { words: ['yoga', 'stretch', 'mobility', 'pilates'], color: '#a7f3d0', icon: '<circle cx="12" cy="4.5" r="1.8"/><path d="M4 9.5l8 1.5 8-1.5M12 11v4.5l-4 5M12 15.5l4 5"/>' },
  { words: ['fruit', 'veg', 'eat', 'diet', 'healthy', 'salad', 'protein', 'meal', 'food'], color: '#b8f35a', icon: '<path d="M12 8c-2-1.5-6-1.5-7 2.5S6 20 9 20c1.2 0 2-.6 3-.6s1.8.6 3 .6c3 0 5-5.5 4-9.5S14 6.5 12 8z"/><path d="M12 8c0-2 1-3.5 3-4.5"/>' },
  { words: ['sugar', 'junk', 'smok', 'alcohol', 'soda'], color: '#fde68a', icon: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>' },
  { words: ['journal', 'write', 'diary', 'note', 'gratitude'], color: '#e3b8ff', icon: '<path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M13.5 7l3 3"/>' },
  { words: ['code', 'coding', 'program', 'leetcode', 'dev'], color: '#7dd3fc', icon: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/>' },
  { words: ['vitamin', 'medicine', 'pill', 'supplement', 'creatine'], color: '#99f6e4', icon: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/>' },
  { words: ['skin', 'face', 'teeth', 'floss', 'shower', 'groom'], color: '#c7d2fe', icon: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/>' },
  { words: ['phone', 'screen', 'social', 'scroll'], color: '#f0abfc', icon: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>' },
];

// Habits nothing matches: a plain check in the theme colour.
const DEFAULT_LOOK = { color: 'var(--green)', icon: '<path d="M21 12a9 9 0 1 1-6.2-8.56"/><path d="M22 4L12 14l-3-3"/>' };

export function habitLook(name) {
  const n = ` ${String(name || '').toLowerCase()} `;
  return LOOKS.find((l) => l.words.some((w) => n.includes(w))) || DEFAULT_LOOK;
}

export const habitIcon = (name, size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${habitLook(name).icon}</svg>`;
