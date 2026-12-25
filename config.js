/*
 * SETTINGS — change these before you print the QR code.
 *
 *   name : the nephew's name, shown in the greeting ("" = no name).
 *   code : the 3-digit padlock code, as text ("042" is fine).
 *          Best: 000..170. Codes above 405 do not work.
 *   seed : any number. Change it to get different questions for the same code.
 *
 * After a change, run:  node tools/check.js
 * It prints the questions and the full solution so you can verify them.
 */
var GAME_CONFIG = {
  name: "Тошко",
  code: "103",
  seed: 1,
};

if (typeof module === "object" && module.exports) module.exports = GAME_CONFIG;
