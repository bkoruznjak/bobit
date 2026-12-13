// Extensible vocabulary categories — add any new category object here to expand the game!

export const GAME_VERSION = 'v1.0.4';

export const CATEGORIES = [
    {
        id: 'colors',
        name: 'Colors',
        icon: '🎨',
        type: 'color',
        items: [
            { word: 'Red', value: '#ef4444' },
            { word: 'Blue', value: '#3b82f6' },
            { word: 'Green', value: '#22c55e' },
            { word: 'Yellow', value: '#facc15' },
            { word: 'Orange', value: '#f97316' },
            { word: 'Purple', value: '#a855f7' },
            { word: 'Pink', value: '#ec4899' },
            { word: 'Black', value: '#111827' },
            { word: 'White', value: '#f8fafc' },
            { word: 'Brown', value: '#92400e' },
            { word: 'Gray', value: '#64748b' },
            { word: 'Cyan', value: '#06b6d4' }
        ]
    },
    {
        id: 'animals',
        name: 'Animals',
        icon: '🐾',
        type: 'emoji',
        items: [
            { word: 'Dog', value: '🐶' },
            { word: 'Cat', value: '🐱' },
            { word: 'Lion', value: '🦁' },
            { word: 'Elephant', value: '🐘' },
            { word: 'Frog', value: '🐸' },
            { word: 'Penguin', value: '🐧' },
            { word: 'Owl', value: '🦉' },
            { word: 'Whale', value: '🐳' },
            { word: 'Monkey', value: '🐵' },
            { word: 'Fox', value: '🦊' },
            { word: 'Bear', value: '🐻' },
            { word: 'Rabbit', value: '🐰' },
            { word: 'Turtle', value: '🐢' },
            { word: 'Butterfly', value: '🦋' },
            { word: 'Bee', value: '🐝' },
            { word: 'Octopus', value: '🐙' }
        ]
    },
    {
        id: 'numbers',
        name: 'Numbers',
        icon: '🔢',
        type: 'number',
        items: [
            { word: 'One', value: '1' },
            { word: 'Two', value: '2' },
            { word: 'Three', value: '3' },
            { word: 'Four', value: '4' },
            { word: 'Five', value: '5' },
            { word: 'Six', value: '6' },
            { word: 'Seven', value: '7' },
            { word: 'Eight', value: '8' },
            { word: 'Nine', value: '9' },
            { word: 'Ten', value: '10' },
            { word: 'Eleven', value: '11' },
            { word: 'Twelve', value: '12' },
            { word: 'Twenty', value: '20' },
            { word: 'Fifty', value: '50' },
            { word: 'Hundred', value: '100' }
        ]
    },
    {
        id: 'objects',
        name: 'Objects',
        icon: '📦',
        type: 'emoji',
        items: [
            { word: 'Book', value: '📖' },
            { word: 'Key', value: '🔑' },
            { word: 'Clock', value: '⏰' },
            { word: 'Umbrella', value: '☂️' },
            { word: 'Guitar', value: '🎸' },
            { word: 'Camera', value: '📷' },
            { word: 'Bicycle', value: '🚲' },
            { word: 'Chair', value: '🪑' },
            { word: 'Lamp', value: '💡' },
            { word: 'Scissors', value: '✂️' },
            { word: 'Apple', value: '🍎' },
            { word: 'Cup', value: '☕' },
            { word: 'Backpack', value: '🎒' },
            { word: 'Glasses', value: '👓' },
            { word: 'Hammer', value: '🔨' },
            { word: 'Rocket', value: '🚀' }
        ]
    }
];

export const DIFFICULTIES = [
    { id: 'relaxed', label: 'Relaxed', maxFuse: 18, gainSec: 2.2, penaltySec: 3.0, bossGainSec: 5.5 },
    { id: 'normal', label: 'Normal', maxFuse: 14, gainSec: 1.6, penaltySec: 3.5, bossGainSec: 5.0 },
    { id: 'turbo', label: 'Turbo', maxFuse: 10, gainSec: 1.1, penaltySec: 3.5, bossGainSec: 4.0 }
];

// Fill-in-the-Blank Boss Round sentences (triggers every 10 rounds)
export const BOSS_SENTENCES = [
    { categoryId: 'objects', answer: 'Umbrella', sentence: 'I use an _____ when it rains.' },
    { categoryId: 'objects', answer: 'Book', sentence: 'I like to read a _____ before bed.' },
    { categoryId: 'objects', answer: 'Key', sentence: 'I unlock the front door with a _____.' },
    { categoryId: 'objects', answer: 'Rocket', sentence: 'Astronauts fly to the moon in a _____.' },
    { categoryId: 'objects', answer: 'Camera', sentence: 'I take holiday photos with a _____.' },
    { categoryId: 'objects', answer: 'Clock', sentence: 'Look at the _____ to see the time.' },
    { categoryId: 'animals', answer: 'Whale', sentence: 'The giant _____ swims in the ocean.' },
    { categoryId: 'animals', answer: 'Cat', sentence: 'The little _____ says meow.' },
    { categoryId: 'animals', answer: 'Lion', sentence: 'The _____ is the king of the jungle.' },
    { categoryId: 'animals', answer: 'Frog', sentence: 'The green _____ hops near the pond.' },
    { categoryId: 'animals', answer: 'Dog', sentence: 'My friendly _____ loves to bark and fetch.' },
    { categoryId: 'animals', answer: 'Owl', sentence: 'The wise _____ stays awake at night.' },
    { categoryId: 'colors', answer: 'Blue', sentence: 'On a sunny day, the sky is _____.' },
    { categoryId: 'colors', answer: 'Green', sentence: 'Fresh grass and tree leaves are _____.' },
    { categoryId: 'colors', answer: 'Yellow', sentence: 'Ripe bananas and lemons are _____.' },
    { categoryId: 'colors', answer: 'White', sentence: 'Fresh winter snow is _____.' },
    { categoryId: 'colors', answer: 'Red', sentence: 'Fire trucks and strawberries are _____.' },
    { categoryId: 'numbers', answer: 'Eight', sentence: 'A spider has _____ legs.' },
    { categoryId: 'numbers', answer: 'Ten', sentence: 'You have _____ fingers on both hands.' },
    { categoryId: 'numbers', answer: 'Twelve', sentence: 'There are _____ months in a year.' },
    { categoryId: 'numbers', answer: 'Two', sentence: 'A bicycle has _____ wheels.' },
    { categoryId: 'numbers', answer: 'Four', sentence: 'A car has _____ wheels.' }
];
