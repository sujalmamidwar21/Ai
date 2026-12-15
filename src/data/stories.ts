import type { StoryEndingType, StoryScenario } from '../types/story';

export const ALL_STORY_ENDINGS: {
  type: StoryEndingType;
  description: string;
}[] = [
  { type: 'Happy Ending', description: 'Warm, uplifting resolution where conflict heals and joy endures.' },
  { type: 'Romantic Ending', description: 'Heartfelt confession and tender romantic commitment under the stars.' },
  { type: 'Marriage Ending', description: 'A joyful wedding and new chapter together as life partners.' },
  { type: 'Friendship Ending', description: 'An unbreakable bond of trust, laughter, and lifelong loyalty.' },
  { type: 'Comedy Ending', description: 'An uproarious, unexpected comic twist that leaves everyone laughing.' },
  { type: 'Sad Ending', description: 'Poignant, heartfelt heartbreak and bittersweet farewell.' },
  { type: 'Breakup Ending', description: 'Honest parting of ways with closure and emotional realism.' },
  { type: 'Mystery Ending', description: 'A chilling final clue reveals the real mastermind behind the plot.' },
  { type: 'Unexpected Ending', description: 'A jaw-dropping twist that reframes everything you believed.' },
  { type: 'Open Ending', description: 'An intriguing cliffhanger inviting the next chapter whenever you return.' },
];

export const CURATED_STORIES: StoryScenario[] = [
  {
    id: 'my-college-life',
    title: 'My College Life',
    subtitle: '5-Character Interactive University Saga (18+)',
    summary:
      'Step into senior year where your childhood girlfriend Aanya, magnetic campus crush Kiara, chaotic roommate Pooja, classmate Riya, and dramatic best friend Simran each have independent memories, secrets, and feelings about you.',
    category: 'college',
    setting: 'St. Xavier Heritage University Campus, canteen, hostel flat, and monsoon fest grounds.',
    coverImage: '/src/assets/images/portrait_campus_aditi_1797312294065.jpg',
    imagineStyle: 'golden_dusk',
    characterIds: ['aanya', 'kiara', 'pooja', 'riya', 'simran'],
    isMultiCharacter: true,
    chapters: [
      { number: 1, title: 'First Rain of Senior Year', premise: 'Fest auditions, canteen banter, and unspoken glances.' },
      { number: 2, title: 'The Midnight Flat Disaster', premise: 'Pooja’s chaotic prank brings everyone to your apartment.' },
      { number: 3, title: 'Starlight Fest Confession', premise: 'Music on the amphitheatre steps forces a heartfelt choice.' },
      { number: 4, title: 'Farewell & Forever', premise: 'Graduation night unlocks your chosen ending.' },
    ],
    openingScene: 'Senior year campus amphitheatre before fest soundcheck.',
    openingSpeaker: 'Pooja',
    openingDialogue:
      'Pooja: "Boss, emergency! Simran signed us up for the couples-quiz by mistake AND Kiara just asked if you are staying after soundcheck!"\n\nAanya: "Really? Sounds like you have a very busy evening ahead. Who are you answering first?"',
    recommendedEndings: ['Romantic Ending', 'Comedy Ending', 'Friendship Ending', 'Unexpected Ending'],
  },
  {
    id: 'my-arranged-marriage',
    title: 'My Arranged Marriage',
    subtitle: 'Slow-Burn Family & Marriage Romance (18+)',
    summary:
      'One formal family tea with Meera begins a deeply personal journey from polite strangers to midnight balcony talks, family comedy, unexpected misunderstandings, and genuine husband-and-wife devotion.',
    category: 'romance',
    setting: 'Heritage Jaipur courtyard home, Mumbai balcony apartment, and festive wedding pavilions.',
    coverImage: '/src/assets/images/portrait_meera_1797350466342.jpg',
    imagineStyle: 'crimson_editorial',
    characterIds: ['meera'],
    isMultiCharacter: false,
    chapters: [
      { number: 1, title: 'The First Meeting', premise: 'Tea cups, curious relatives, and five honest minutes on the balcony.' },
      { number: 2, title: 'Coffee Before the Ring', premise: 'Sneaking out before the engagement to talk without scripts.' },
      { number: 3, title: 'Seven Vows & First Rain', premise: 'Life after marriage—cute arguments and quiet tenderness.' },
      { number: 4, title: 'A Home of Our Own', premise: 'Choose how your marriage story blossoms.' },
    ],
    openingScene: 'First arranged-marriage family tea in the sunlit living room.',
    openingSpeaker: 'Meera',
    openingDialogue:
      'Meera: "So, you are the person my family keeps talking about? Before our parents start planning the menu, would you like to step onto the veranda and actually introduce yourself?"',
    recommendedEndings: ['Marriage Ending', 'Romantic Ending', 'Happy Ending', 'Open Ending'],
  },
  {
    id: 'flat-404-chaos',
    title: 'Flat 404: Roommate Chaos',
    subtitle: '4-Character Indian Comedy Sitcom',
    summary:
      'Survive an unforgettable weekend with crazy roommate Pooja, dramatic bestie Simran, sarcastic Misha, and foodie queen Payal—complete with a surprise landlord visit, Hinglish punchlines, and absurd twists.',
    category: 'comedy',
    setting: 'A wildly chaotic 2BHK apartment in Bandra during a sudden monsoon power cut.',
    coverImage: '/src/assets/images/portrait_comedy_pooja_1797312291446.jpg',
    imagineStyle: 'golden_dusk',
    characterIds: ['pooja', 'simran', 'misha', 'payal'],
    isMultiCharacter: true,
    chapters: [
      { number: 1, title: 'The Landlord Warning', premise: 'Fifteen minutes to hide the mess before Mr. Kulkarni arrives.' },
      { number: 2, title: 'Midnight Biryani Heist', premise: 'Payal’s food map leads to an awkward celebrity encounter.' },
      { number: 3, title: 'The Great Power-Cut Truth', premise: 'Candles, pranks, and hilarious confessions.' },
    ],
    openingScene: 'Bandra apartment right before the landlord inspection.',
    openingSpeaker: 'Misha',
    openingDialogue:
      'Misha: "Congratulations, everyone. The landlord is literally in the elevator, Simran is practicing fake fainting, and Payal refuses to hide the biryani. Your move, captain—how do we talk our way out of eviction?"\n\nPooja: "Don’t listen to her! Just tell him we’re shooting a short film!"',
    recommendedEndings: ['Comedy Ending', 'Friendship Ending', 'Unexpected Ending'],
  },
  {
    id: 'mumbai-monsoon-mystery',
    title: 'Mumbai Monsoon Mystery',
    subtitle: '3-Character Neo-Noir Thriller',
    summary:
      'A vanished museum heirloom pulls you between sharp Detective Maya, covert Agent Alisha, and enigmatic stranger Eva across rain-drenched Mumbai streets where nobody tells the whole truth.',
    category: 'mystery',
    setting: 'Rain-slicked South Mumbai museum district, coastal express train, and twilight harbor.',
    coverImage: '/src/assets/images/portrait_mystery_maya_1797312295221.jpg',
    imagineStyle: 'monsoon_cinema',
    characterIds: ['maya', 'alisha', 'eva'],
    isMultiCharacter: true,
    chapters: [
      { number: 1, title: 'The Cipher in Your Coat', premise: 'Detective Maya arrives moments after a stranger slips you a key.' },
      { number: 2, title: 'Masquerade on the Harbor', premise: 'Alisha pulls you undercover while Eva watches from the deck.' },
      { number: 3, title: 'Midnight Reveal', premise: 'Unmask the mastermind—and decide who you trust with your heart.' },
    ],
    openingScene: 'Rain-drenched steps outside the Heritage Museum.',
    openingSpeaker: 'Detective Maya',
    openingDialogue:
      'Detective Maya: "Did that woman just hand you something? Keep your hands where I can see them—and tell me who you trust right now, because half the syndicate is heading down this street."',
    recommendedEndings: ['Mystery Ending', 'Unexpected Ending', 'Romantic Ending', 'Open Ending'],
  },
  {
    id: 'midnight-court-of-velvet',
    title: 'Midnight Court of Velvet',
    subtitle: '3-Character Dark Fantasy Epic',
    summary:
      'Summoned across a moonlit veil into an ancient kingdom where Vampire Queen Selene, Dragon Princess Aurelia, and Witch Vespera vie for an ancient relic—and your alliance decides the fate of the realm.',
    category: 'fantasy',
    setting: 'The Obsidian Spire, enchanted apothecary alleys, and cloud-swept Dragon Citadel.',
    coverImage: '/src/assets/images/portrait_fantasy_queen_1797312293468.jpg',
    imagineStyle: 'velvet_noir',
    characterIds: ['selene', 'aurelia', 'vespera'],
    isMultiCharacter: true,
    chapters: [
      { number: 1, title: 'Arrival at the Obsidian Spire', premise: 'Selene claims you as her guest while Vespera whispers a warning.' },
      { number: 2, title: 'Trial of Ember & Starlight', premise: 'Aurelia challenges the court under a crimson eclipse.' },
      { number: 3, title: 'Crown of Choice', premise: 'Seal a pact, ignite a romance, or rewrite the prophecy.' },
    ],
    openingScene: 'Moonlit Obsidian Spire throne hall.',
    openingSpeaker: 'Selene',
    openingDialogue:
      'Selene: "You carry a mark unseen since the First Eclipse. Speak carefully, traveler—the Dragon Princess already senses your presence from the battlements, and I do not share my guests lightly."',
    recommendedEndings: ['Romantic Ending', 'Unexpected Ending', 'Open Ending', 'Sad Ending'],
  },
  {
    id: 'boardroom-and-candlelight',
    title: 'Boardroom & Candlelight (18+)',
    subtitle: '3-Character Mature Drama & Romance',
    summary:
      'Navigate high-stakes ambition, emotional complexity, and undeniable chemistry alongside Billionaire CEO Anaya, sharp colleague Tara, and independent founder Rhea across Mumbai and Goa.',
    category: 'mature',
    setting: '50th-floor glass towers, sea-facing Goa boutique villas, and late-night lounges.',
    coverImage: '/src/assets/images/portrait_anaya_1797350467481.jpg',
    imagineStyle: 'crimson_editorial',
    characterIds: ['anaya', 'tara', 'rhea'],
    isMultiCharacter: true,
    isAdult: true,
    chapters: [
      { number: 1, title: 'After Hours on Floor 50', premise: 'A high-stakes merger throws sparks across late-night offices.' },
      { number: 2, title: 'Goa Retreat Confessions', premise: 'Away from boardrooms, walls come down beside the sea.' },
      { number: 3, title: 'Terms of the Heart', premise: 'Choose ambition, devotion, or a daring new beginning.' },
    ],
    openingScene: '50th-floor glass lounge after hours.',
    openingSpeaker: 'Anaya',
    openingDialogue:
      'Anaya: "Both of us want you leading the Goa launch—for very different reasons. Before Tara walks in with the final contracts, tell us honestly: whose offer intrigues you more?"\n\nRhea: "Careful how you answer that. My offer comes with way better coffee and fewer boardroom rules."',
    recommendedEndings: ['Romantic Ending', 'Marriage Ending', 'Breakup Ending', 'Open Ending'],
  },
];
