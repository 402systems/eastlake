/**
 * Conversation scenarios. `brief` goes into the tutor's prompt; the rest is
 * shown in the app (GET /scenarios). Add or edit freely.
 */
export interface Scenario {
  id: string;
  title: string;
  emoji: string;
  brief: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'free',
    title: 'Free chat',
    emoji: '💬',
    brief:
      'Casual conversation as a friendly Bengaluru local. Ask about my day, plans, food, family. Follow my lead on topics.',
  },
  {
    id: 'darshini',
    title: 'Ordering at a darshini',
    emoji: '☕',
    brief:
      'You run the counter at a busy darshini. I am ordering breakfast and coffee, asking what is fresh, paying, and maybe complaining that the coffee is cold.',
  },
  {
    id: 'auto',
    title: 'Auto-rickshaw ride',
    emoji: '🛺',
    brief:
      'You are an auto driver. I need to get somewhere, negotiate the fare or ask you to go by meter, give directions, and handle a detour.',
  },
  {
    id: 'family_call',
    title: 'Calling a relative',
    emoji: '📞',
    brief:
      'You are my aunt (ಚಿಕ್ಕಮ್ಮ) on a phone call. Use warm family register. Ask about health, work, marriage plans, when I am visiting. I should use respectful forms with you.',
  },
  {
    id: 'office',
    title: 'Office small talk',
    emoji: '💼',
    brief:
      'You are a Kannadiga colleague. Chat about the weekend, traffic, a cricket match, lunch plans. Mix in the light English code-switching that is natural in Bengaluru offices.',
  },
  {
    id: 'story',
    title: 'Tell me a story',
    emoji: '📖',
    brief:
      'Ask me to narrate something that happened to me (a trip, a festival, a childhood memory). Prompt me to keep going with follow-up questions. This drills past tense and connectors.',
  },
];

export function getScenario(id: string): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
