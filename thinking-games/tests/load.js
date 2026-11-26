// Loads game modules in Node (no DOM) so engines can be tested.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console, setTimeout, clearTimeout, Math, JSON });
ctx.window = ctx; ctx.globalThis = ctx;
vm.runInContext(fs.readFileSync(path.join(root, 'core.js'), 'utf8'), ctx);
module.exports = function load(id) {
  vm.runInContext(fs.readFileSync(path.join(root, 'games', id + '.js'), 'utf8'), ctx);
  return ctx.Games.byId(id);
};
module.exports.Games = ctx.Games;
