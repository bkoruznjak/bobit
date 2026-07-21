import { createGame } from './game.js';

var canvas = document.getElementById('game-canvas');
var game = createGame(canvas);
game.init();
