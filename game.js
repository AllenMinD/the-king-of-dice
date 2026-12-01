'use strict';

const TARGET = 3000;
const DICE_COUNT = 6;
const players = ['你', '酒馆骰手'];
const trayIds = ['player', 'opponent'];
const $ = id => document.getElementById(id);

// Only selections whose every die contributes points can be committed.
function score(dice) {
  if (!dice.length) return 0;
  const counts = Array(7).fill(0);
  dice.forEach(value => counts[value]++);
  if (counts.slice(1).every(Boolean)) return 1500;
  for (const [start, points] of [[1, 500], [2, 750]]) {
    if (!counts.slice(start, start + 5).every(Boolean)) continue;
    if (dice.length === 5) return points;
    const spare = dice.find(value => counts[value] > 1 || value < start || value >= start + 5);
    if (spare === 1 || spare === 5) return points + (spare === 1 ? 100 : 50);
  }
  let total = 0;
  for (let value = 1; value <= 6; value++) {
    const n = counts[value];
    if (n >= 3) total += (value === 1 ? 1000 : value * 100) * 2 ** (n - 3);
    else if (value === 1 || value === 5) total += n * (value === 1 ? 100 : 50);
    else if (n) return 0;
  }
  return total;
}

function legalPicks(dice) {
  const moves = [];
  for (let mask = 1; mask < 2 ** dice.length; mask++) {
    const indices = dice.map((_, i) => i).filter(i => mask & (1 << i));
    const points = score(indices.map(i => dice[i]));
    if (points) moves.push({indices, points});
  }
  return moves;
}

const angles = [-8, 6, -5, 7, -7, 8];
const pips = [[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
let game, delay;
function emptyDice() {
  return Array.from({length: DICE_COUNT}, () => ({value: 0, held: false}));
}

function schedule(action, ms) {
  clearTimeout(delay);
  delay = setTimeout(() => {
    if ($('dialog').open) schedule(action, 250);
    else action();
  }, ms);
}
function newGame() {
  clearTimeout(delay);
  game = {
    totals: [0, 0],
    dice: players.map(emptyDice),
    player: 0,
    round: 1,
    pot: 0,
    selected: [],
    phase: 'ready',
    hint: '掷出六颗骰子，开始你的回合。'
  };
  $('log').replaceChildren();
  record('对局开始，由你先手。');
  render();
}
function record(message) {
  const entry = document.createElement('li');
  const label = document.createElement('small');
  label.textContent = '第 ' + game.round + ' 轮';
  entry.append(label, document.createTextNode(message));
  $('log').prepend(entry);
}
function currentDice() {
  return game.dice[game.player];
}

function pending() {
  return score(game.selected.map(index => currentDice()[index].value));
}
function face(value, side) {
  const p = pips[value].map(cell => '<i class="pip" style="grid-area:'+ (Math.floor((cell-1)/3)+1) + '/' + ((cell-1)%3+1) +'"></i>').join('');
  return '<span class="face '+side+(value===1?' single':'')+'" aria-hidden="true">'+p+'</span>';
}
function renderDice(player, tossed) {
  const id = trayIds[player];
  const active = player === game.player && game.phase !== 'over';
  const dice = game.dice[player];
  const grid = $(id + 'Dice');
  $(id + 'Tray').classList.toggle('active', active);
  $(id + 'TrayStatus').textContent = active && game.phase !== 'ready'
    ? '本回合'
    : active || !dice.some(die => die.value) ? '待掷骰' : '上回合';

  const slots = dice.map(({value, held}, index) => {
    const slot = document.createElement('div');
    slot.className = 'die-slot';
    if (!value) {
      slot.classList.add('empty');
      slot.setAttribute('aria-hidden', 'true');
      return slot;
    }

    const button = document.createElement('button');
    const selected = active && game.selected.includes(index);
    button.type = 'button';
    button.className = 'die';
    if (active && tossed.includes(index)) button.classList.add('toss');
    if (held) button.classList.add('held');
    button.style.setProperty('--angle', angles[index] + 'deg');
    button.disabled = player !== 0 || !active || game.phase !== 'pick' || held;
    button.setAttribute('aria-label', '第 ' + (index + 1) + ' 颗，' + value + ' 点' + (held ? '，已留骰' : ''));
    button.setAttribute('aria-pressed', selected);

    const side = value === 1 || value === 6 ? 3 : 1;
    const bottom = [2, 3, 4, 5].find(n => ![value, 7 - value, side, 7 - side].includes(n));
    button.innerHTML = '<span class="cube">' + face(value, 'front') + face(side, 'side') + face(bottom, 'base') + '</span>';
    if (!button.disabled) {
      button.onclick = () => {
        if (selected) game.selected = game.selected.filter(i => i !== index);
        else game.selected.push(index);
        game.hint = game.selected.length && !pending()
          ? '所选骰子无法全部计分，请调整选择。'
          : '选好骰子后，可以继续掷或收分。';
        render();
        grid.children[index].firstElementChild.focus({preventScroll: true});
      };
    }
    slot.append(button);
    return slot;
  });
  grid.replaceChildren(...slots);
}
function render(tossed = []) {
  const g = game, points = pending();
  $('round').textContent = '第 '+g.round+' 轮';
  $('turn').textContent = g.phase==='over'?'对局结束':(g.player?'酒馆骰手的回合':'你的回合');
  $('hint').textContent = g.hint;
  $('pot').textContent = g.pot.toLocaleString();
  $('pending').textContent = points.toLocaleString();
  $('scores').innerHTML = players.map((name,i)=>'<div class="score"><div class="scoreline"><span>'+name+'</span><b>'+g.totals[i].toLocaleString()+'</b></div><div class="track"><i style="width:'+Math.min(100,g.totals[i]/TARGET*100)+'%"></i></div></div>').join('');
  const canPick = g.player===0 && g.phase==='pick' && points>0;
  $('bank').disabled = !canPick;
  $('roll').disabled = !(canPick || g.phase==='over' || (g.phase==='ready' && !g.player));
  $('roll').textContent = g.phase==='over'?'再来一局':g.phase==='pick'?'继续掷骰':'掷出骰子';
  players.forEach((_, player) => renderDice(player, tossed));
}
function finishTurn(message, tossed) {
  record(message);
  game.hint = message;
  game.phase = 'end';
  game.selected = [];
  game.pot = 0;
  if (game.player === 1 && Math.max(...game.totals) >= TARGET) {
    const [yours, opponents] = game.totals;
    const winner = yours === opponents ? null : yours > opponents ? 0 : 1;
    game.phase = 'over';
    game.hint = winner === null ? '双方同分，本局平局。' : players[winner]+'赢得了这场对局！';
    record(game.hint);
    render(tossed);
    showResult(winner);
    return;
  }
  schedule(() => {
    game.player = 1-game.player;
    if (!game.player) {
      game.round++;
      game.dice[game.player] = emptyDice();
    }
    game.phase = 'ready';
    game.hint = game.player?'酒馆骰手准备掷骰。':'轮到你了，掷出六颗骰子。';
    if (game.player && game.totals[0] >= TARGET) {
      game.hint = '你已达标，酒馆骰手打完本回合后比较总分。';
    }
    render();
    if (game.player) schedule(roll, 650);
  }, 1250);
  render(tossed);
}

function showResult(winner) {
  const dialog = $('resultDialog');
  $('resultTitle').textContent = winner === null ? '平局' : winner === 0 ? '你赢了！' : players[1] + '获胜';
  $('resultPlayerScore').textContent = game.totals[0].toLocaleString();
  $('resultOpponentScore').textContent = game.totals[1].toLocaleString();
  dialog.dataset.winner = winner === null ? 'draw' : trayIds[winner];
  dialog.returnValue = '';
  dialog.showModal();
}

function commit(bank) {
  const points = pending();
  if (game.phase !== 'pick' || !points) return;
  game.pot += points;
  const dice = currentDice();
  game.selected.forEach(index => { dice[index].held = true; });
  game.selected = [];
  if (bank) {
    game.totals[game.player] += game.pot;
    finishTurn(players[game.player]+'收下 '+game.pot+' 分。');
  } else {
    if (dice.every(die => die.held)) record(players[game.player]+'的骰子全部计分，重新掷六颗。');
    roll();
  }
}
function roll() {
  const sound = $('rollSound');
  sound.currentTime = 0;
  // The game keeps running if the browser blocks audio playback.
  sound.play().catch(() => {});

  if (game.phase === 'ready' || currentDice().every(die => die.held)) {
    game.dice[game.player] = emptyDice();
  }
  const dice = currentDice();
  const tossed = [];
  dice.forEach((die, index) => {
    if (die.held) return;
    die.value = 1 + Math.floor(Math.random() * 6);
    tossed.push(index);
  });
  const moves = legalPicks(tossed.map(index => dice[index].value));
  if (!moves.length) {
    finishTurn(players[game.player]+'爆骰，本回合'+(game.pot?'失去 '+game.pot+' 分。':'得 0 分。'), tossed);
    return;
  }
  game.phase = 'pick';
  game.hint = game.player ? '酒馆骰手正在选骰。' : '点选可计分的骰子。';
  render(tossed);
  if (!game.player) return;
  schedule(() => {
    const best = moves.reduce((a,b)=>b.points>a.points?b:a);
    game.selected = best.indices.map(index => tossed[index]);
    const total = game.pot+best.points;
    const left = tossed.length - best.indices.length || DICE_COUNT;
    const projectedScore = game.totals[1] + total;
    const bank = game.totals[0] >= TARGET
      ? projectedScore >= game.totals[0]
      : projectedScore >= TARGET || total >= 550 || (left <= 2 && total >= 150);
    game.hint = '酒馆骰手选中了 '+best.points+' 分。';
    render();
    schedule(()=>commit(bank),700);
  },700);
}

$('roll').onclick = () => {
  if (game.phase==='over') newGame();
  else if (game.phase==='ready') roll();
  else commit(false);
};
$('bank').onclick = () => commit(true);

function guideDice(dice, keepCount) {
  const labels = [];
  const faces = dice.map((value, index) => {
    let state = '';
    let label = value + ' 点';
    if (keepCount !== undefined) {
      const selected = index < keepCount;
      state = selected ? ' chosen' : ' unchosen';
      label += selected ? '（选中）' : '（未选）';
    }
    labels.push(label);
    return '<span class="guide-die' + state + '">' + face(value, 'guide-die-face') + '</span>';
  });
  return '<span class="guide-dice" role="img" aria-label="' + labels.join('、') + '">' +
    faces.join('') + '</span>';
}

function renderRuleExample() {
  const dice = [1, 2, 2, 2, 5, 6];
  const bankCount = 5;
  const rollCount = 4;
  $('bankExampleDice').innerHTML = guideDice(dice, bankCount);
  $('rollExampleDice').innerHTML = guideDice(dice, rollCount);
  $('bankExampleScore').textContent = '收下 ' + score(dice.slice(0, bankCount)) + ' 分';
  $('rollExampleScore').textContent = '暂存 ' + score(dice.slice(0, rollCount)) + ' 分';
}

function renderScoreGuide() {
  const basic = new Set();
  const singleAndStraight = [[1], [5], [1, 2, 3, 4, 5], [2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]];
  const formatScore = points => points.toLocaleString('zh-CN');
  const scoreRow = (label, points) =>
    '<tr><th scope="row">' + label + '</th><td>' + formatScore(points) + '</td></tr>';

  $('singleAndStraightScores').innerHTML = singleAndStraight.map(dice => {
    basic.add(dice.join(''));
    return scoreRow(guideDice(dice), score(dice));
  }).join('');

  const matchingRows = [];
  for (let value = 1; value <= 6; value++) {
    const cells = [];
    for (let count = 3; count <= DICE_COUNT; count++) {
      const dice = Array(count).fill(value);
      basic.add(dice.join(''));
      cells.push('<td>' + formatScore(score(dice)) + '</td>');
    }
    matchingRows.push('<tr><th scope="row">' + guideDice([value]) + '</th>' + cells.join('') + '</tr>');
  }
  $('matchingScores').innerHTML = matchingRows.join('');

  const combined = Array.from({length: DICE_COUNT + 1}, () => []);
  // Enumerate sorted rolls so each set of dice appears once, regardless of throw order.
  function collect(dice, firstFace) {
    if (dice.length === DICE_COUNT) return;
    for (let face = firstFace; face <= 6; face++) {
      const pick = [...dice, face];
      const points = score(pick);
      if (points && !basic.has(pick.join(''))) {
        combined[pick.length].push(scoreRow(guideDice(pick), points));
      }
      collect(pick, face);
    }
  }
  collect([], 1);
  const total = combined.reduce((count, rows) => count + rows.length, 0);
  $('combinedSummary').textContent = '查看 ' + total + ' 种叠加组合';
  $('combinedScores').innerHTML = combined.map((rows, count) => rows.length
    ? '<table class="rule-table"><thead><tr><th scope="col">' + count +
      ' 颗骰子</th><th scope="col">分数</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>'
    : '').join('');
}

function showDialog(restart, scoreOnly = false) {
  const dialog = $('dialog');
  const guide = $('rulesGuide');
  $('dialogTitle').textContent = restart ? '重新开局？' : '玩法与计分';
  $('restartMessage').hidden = !restart;
  guide.hidden = restart;
  $('confirmRestart').hidden = !restart;
  dialog.classList.toggle('rules', !restart);
  dialog.showModal();
  if (restart) return;

  guide.scrollTop = 0;
  if (scoreOnly) {
    const heading = $('scoreGuideTitle');
    guide.scrollTop = heading.getBoundingClientRect().top - guide.getBoundingClientRect().top;
    heading.focus({preventScroll: true});
  } else {
    guide.focus({preventScroll: true});
  }
}
$('help').onclick = ()=>showDialog(false);
$('scoreHelp').onclick = () => showDialog(false, true);
$('restart').onclick = ()=>showDialog(true);
$('closeDialog').onclick = ()=>$('dialog').close();
$('confirmRestart').onclick = ()=>{ $('dialog').close(); newGame(); };
$('resultDialog').addEventListener('close', event => {
  if (event.currentTarget.returnValue === 'rematch') newGame();
  $('roll').focus({preventScroll: true});
});
renderRuleExample();
renderScoreGuide();
newGame();
