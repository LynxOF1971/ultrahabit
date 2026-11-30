// Made by scripts/make-quotes.py from scripts/quotes.json. Edit that file, not this one.
export const QUOTES = [
  {
    "text": "Well begun is half done.",
    "author": "Aristotle"
  },
  {
    "text": "It does not matter how slowly you go as long as you do not stop.",
    "author": "Confucius"
  },
  {
    "text": "The journey of a thousand miles begins with one step.",
    "author": "Lao Tzu"
  },
  {
    "text": "Waste no more time arguing what a good man should be. Be one.",
    "author": "Marcus Aurelius"
  },
  {
    "text": "While we are postponing, life speeds by.",
    "author": "Seneca"
  },
  {
    "text": "It is not that we have a short time to live, but that we waste a lot of it.",
    "author": "Seneca"
  },
  {
    "text": "First say to yourself what you would be; and then do what you have to do.",
    "author": "Epictetus"
  },
  {
    "text": "No man is free who is not master of himself.",
    "author": "Epictetus"
  },
  {
    "text": "Lost time is never found again.",
    "author": "Benjamin Franklin"
  },
  {
    "text": "Well done is better than well said.",
    "author": "Benjamin Franklin"
  },
  {
    "text": "Energy and persistence conquer all things.",
    "author": "Benjamin Franklin"
  },
  {
    "text": "Have you somewhat to do tomorrow? Do it today.",
    "author": "Benjamin Franklin"
  },
  {
    "text": "Our life is frittered away by detail. Simplify, simplify.",
    "author": "Henry David Thoreau"
  },
  {
    "text": "Knowing is not enough; we must apply. Willing is not enough; we must do.",
    "author": "Goethe"
  },
  {
    "text": "The secret of getting ahead is getting started.",
    "author": "Mark Twain"
  },
  {
    "text": "Do what you can, with what you have, where you are.",
    "author": "Theodore Roosevelt"
  },
  {
    "text": "Genius is one percent inspiration and ninety-nine percent perspiration.",
    "author": "Thomas Edison"
  },
  {
    "text": "Patience and diligence, like faith, remove mountains.",
    "author": "William Penn"
  },
  {
    "text": "Plans are nothing; planning is everything.",
    "author": "Dwight D. Eisenhower"
  },
  {
    "text": "Act as if what you do makes a difference. It does.",
    "author": "William James"
  },
  {
    "text": "Begin, be bold, and venture to be wise.",
    "author": "Horace"
  },
  {
    "text": "Rule your mind or it will rule you.",
    "author": "Horace"
  },
  {
    "text": "Dripping water hollows out stone, not through force but through persistence.",
    "author": "Ovid"
  },
  {
    "text": "Drop by drop is the water pot filled.",
    "author": "Buddha"
  },
  {
    "text": "He who has a why to live can bear almost any how.",
    "author": "Friedrich Nietzsche"
  },
  {
    "text": "Small deeds done are better than great deeds planned.",
    "author": "Peter Marshall"
  },
  {
    "text": "Discipline is the bridge between goals and accomplishment.",
    "author": "Jim Rohn"
  },
  {
    "text": "Either you run the day or the day runs you.",
    "author": "Jim Rohn"
  },
  {
    "text": "Motivation is what gets you started. Habit is what keeps you going.",
    "author": "Jim Ryun"
  },
  {
    "text": "Don't watch the clock; do what it does. Keep going.",
    "author": "Sam Levenson"
  },
  {
    "text": "You will never find time for anything. If you want time, you must make it.",
    "author": "Charles Buxton"
  },
  {
    "text": "The way to get started is to quit talking and begin doing.",
    "author": "Walt Disney"
  },
  {
    "text": "Action is the foundational key to all success.",
    "author": "Pablo Picasso"
  },
  {
    "text": "Perseverance is not a long race; it is many short races one after the other.",
    "author": "Walter Elliot"
  },
  {
    "text": "A goal without a plan is just a wish.",
    "author": "Antoine de Saint-Exupéry"
  },
  {
    "text": "A year from now you may wish you had started today.",
    "author": "Karen Lamb"
  },
  {
    "text": "Fall seven times, stand up eight.",
    "author": "Japanese proverb"
  },
  {
    "text": "The best time to plant a tree was 20 years ago. The second best time is now.",
    "author": "Proverb"
  },
  {
    "text": "Little by little, one travels far.",
    "author": "Proverb"
  },
  {
    "text": "Done is better than perfect.",
    "author": "Saying"
  },
  {
    "text": "One task done beats ten tasks planned.",
    "author": "UltraHabit"
  },
  {
    "text": "Write it down. Do it. Tick it.",
    "author": "UltraHabit"
  },
  {
    "text": "Today is the only day you can finish anything.",
    "author": "UltraHabit"
  },
  {
    "text": "Your streak is a promise to yourself. Keep it.",
    "author": "UltraHabit"
  },
  {
    "text": "A small list finished beats a big list abandoned.",
    "author": "UltraHabit"
  },
  {
    "text": "Future you is counting on what you do in the next hour.",
    "author": "UltraHabit"
  }
];

export const randomQuote = (random = Math.random) => QUOTES[Math.floor(random() * QUOTES.length)];
