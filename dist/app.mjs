import {tossDice,showHold,showPoints} from './motion.mjs?v=29';
import {categories,freshGame,available,scoreFor,totals,commit,isYahtzee} from './engine.mjs';
import {scoreOptions} from './preview.mjs?v=29';
import {celebrationFor} from './celebration.mjs?v=9';
const $=id=>document.getElementById(id),KEY='lucky-roll-v1';
let storageOK=true,saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{storageOK=false;}
function validGame(g){return g&&Array.isArray(g.dice)&&g.dice.length===5&&g.dice.every(x=>Number.isInteger(x)&&x>=1&&x<=6)&&Array.isArray(g.held)&&g.held.length===5&&g.held.every(x=>typeof x==='boolean')&&Number.isInteger(g.rolls)&&g.rolls>=0&&g.rolls<=3&&Number.isInteger(g.extra)&&g.extra>=0&&g.scores&&categories.every(c=>g.scores[c.id]===null||(Number.isInteger(g.scores[c.id])&&g.scores[c.id]>=0&&g.scores[c.id]<=50));}
let game=validGame(saved.game)?saved.game:freshGame();
let pendingResume=(game.rolls>0||categories.some(c=>game.scores[c.id]!==null))&&categories.some(c=>game.scores[c.id]===null);
let sound=saved.sound!==false,records=Array.isArray(saved.records)?saved.records.filter(r=>Number.isInteger(r.score)&&r.score>=0&&typeof r.date==='string').slice(0,10):[];
let scoreFilter='remaining',lastPlay=null;
let selected=null,rolling=false,scoring=false,audioContext,installPrompt=null,finishInlineCelebration=null,inlineCelebration=null,yahtzeeMoment=null;
const yahtzeeVoices=new Set();
let holidayShow=null,holidayShowTimer=null;
const diceFestivalMarkup='<span class="dice-festival" aria-hidden="true"><i class="marquee-bulb" style="left:7%;top:0;--bulb-color:#ffe1a0;--light-delay:0ms"></i><i class="marquee-bulb" style="left:21%;top:0;--bulb-color:#ff7385;--light-delay:65ms"></i><i class="marquee-bulb" style="left:35%;top:0;--bulb-color:#fff9e7;--light-delay:130ms"></i><i class="marquee-bulb" style="left:50%;top:0;--bulb-color:#9fe4b2;--light-delay:195ms"></i><i class="marquee-bulb" style="left:65%;top:0;--bulb-color:#ffe1a0;--light-delay:260ms"></i><i class="marquee-bulb" style="left:79%;top:0;--bulb-color:#ff7385;--light-delay:325ms"></i><i class="marquee-bulb" style="left:93%;top:0;--bulb-color:#fff9e7;--light-delay:390ms"></i><i class="marquee-bulb" style="left:100%;top:25%;--bulb-color:#9fe4b2;--light-delay:455ms"></i><i class="marquee-bulb" style="left:100%;top:50%;--bulb-color:#ffe1a0;--light-delay:520ms"></i><i class="marquee-bulb" style="left:100%;top:75%;--bulb-color:#ff7385;--light-delay:585ms"></i><i class="marquee-bulb" style="left:93%;top:100%;--bulb-color:#fff9e7;--light-delay:650ms"></i><i class="marquee-bulb" style="left:79%;top:100%;--bulb-color:#9fe4b2;--light-delay:715ms"></i><i class="marquee-bulb" style="left:65%;top:100%;--bulb-color:#ffe1a0;--light-delay:780ms"></i><i class="marquee-bulb" style="left:50%;top:100%;--bulb-color:#ff7385;--light-delay:845ms"></i><i class="marquee-bulb" style="left:35%;top:100%;--bulb-color:#fff9e7;--light-delay:910ms"></i><i class="marquee-bulb" style="left:21%;top:100%;--bulb-color:#9fe4b2;--light-delay:975ms"></i><i class="marquee-bulb" style="left:7%;top:100%;--bulb-color:#ffe1a0;--light-delay:1040ms"></i><i class="marquee-bulb" style="left:0;top:75%;--bulb-color:#ff7385;--light-delay:1105ms"></i><i class="marquee-bulb" style="left:0;top:50%;--bulb-color:#fff9e7;--light-delay:1170ms"></i><i class="marquee-bulb" style="left:0;top:25%;--bulb-color:#9fe4b2;--light-delay:1235ms"></i></span>';
let pendingScorecard=null;
function cancelPendingScorecard(){clearTimeout(pendingScorecard);pendingScorecard=null;}
const completed=()=>categories.every(c=>game.scores[c.id]!==null);
function persist(){try{localStorage.setItem(KEY,JSON.stringify({game,sound,records}));}catch{storageOK=false;$('save-note').textContent='Saving is unavailable in this browser. Keep this tab open to continue.';}}
const pips={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
function dieMarkup(value){return Array.from({length:9},(_,i)=>`<span class="pip ${pips[value].includes(i)?'visible':''}"></span>`).join('');}
function renderDice(){
  if(rolling && $('dice').querySelector('.throw'))return;
  const focus=document.activeElement?.dataset?.die,unrolled=game.rolls===0&&!rolling&&!completed()&&!inlineCelebration;
  const shownDice=inlineCelebration?.dice||game.dice;
  $('dice').innerHTML=shownDice.map((value,i)=>`<div class="die-wrap ${game.held[i]?'is-held':''}" style="--roll-delay:${i*35}ms;--rest-angle:${[-4,3,0,-3,4][i]}deg"><button class="die ${unrolled?'unrolled':''}" data-die="${i}" aria-label="${unrolled?`Die ${i+1}: not rolled yet`:`Die ${i+1}: ${value}. ${game.held[i]?'Held. Tap to release.':'Tap to hold.'}`}" aria-pressed="${game.held[i]}" ${pendingResume||!game.rolls||rolling||scoring||completed()?'disabled':''}>${unrolled?`<svg aria-hidden="true" class="unrolled-mark" viewBox="0 0 32 32"><use href="#festive-${i}"/></svg>`:dieMarkup(value)}</button><span class="held-tag">${game.held[i]?'HELD':''}</span></div>`).join('')+diceFestivalMarkup;
  if(focus!==undefined)$('dice').querySelector(`[data-die="${focus}"]`)?.focus({preventScroll:true});
}
function renderRows(){
  const allowed=available(game),ready=game.rolls>0&&!rolling&&!scoring&&!completed();
  const row=c=>{
    const used=game.scores[c.id]!==null,possible=ready&&!used&&allowed.includes(c.id);
    const points=used?game.scores[c.id]:possible?scoreFor(c.id,game):'—';
    const state=used?'used':possible?'open':'waiting';
    const status=used?'✓ Used':possible?'Available':ready?'Joker rule':'Not rolled yet';
    return `<button class="score-row state-${state} ${selected===c.id?'selected':''}" data-category="${c.id}" ${!possible?'disabled':''} aria-pressed="${selected===c.id}" aria-label="${c.name}: ${used?`${points} points, already used`:possible?`${points} points available. ${c.hint}. Select to score`:status}" title="${c.hint}"><span class="row-copy"><span class="row-title">${c.name}</span><span class="category-status">${status}</span></span><span class="score-value ${used?'locked':possible?'possible':''} ${points===0?'zero':''}">${points}<span class="points-label">pts</span></span></button>`;
  };
  const visible=c=>scoreFilter==='all'||(scoreFilter==='used'?game.scores[c.id]!==null:game.scores[c.id]===null);
  const empty=`<p class="empty-section">${scoreFilter==='used'?'No categories used here yet.':'All categories here are used.'}</p>`;
  $('upper-rows').innerHTML=categories.slice(0,6).filter(visible).map(row).join('')||empty;
  $('lower-rows').innerHTML=categories.slice(6).filter(visible).map(row).join('')||empty;
  const used=categories.filter(c=>game.scores[c.id]!==null).length;
  $('remaining-count').textContent=13-used;$('used-count').textContent=used;
  for(const filter of ['remaining','used','all'])$('score-filter-'+filter).setAttribute('aria-pressed',String(scoreFilter===filter));
}

function jokerHint(){
  if(!game.rolls||!isYahtzee(game.dice)||game.scores.yahtzee===null||scoreFilter==='used')return '';
  const matching=categories[game.dice[0]-1];
  if(game.scores[matching.id]===null)return `Joker rule · Choose ${matching.name}.`;
  return categories.slice(6).some(c=>game.scores[c.id]===null)
    ?'Joker rule · Choose a lower category.'
    :'Joker rule · Take a zero in an upper category.';
}

function renderTurn(t, done){
  if(pendingResume){
    $('roll-status-label').textContent='Saved game';
    $('roll-status-detail').textContent=game.rolls?`Roll ${game.rolls} of 3 · Your dice are saved.`:'Ready for the next round.';
    $('hold-hint').textContent='Resume to pick up where you left off';
  }
  $('meter-fill').style.width=$('bonus-fill').style.width;
  $('upper-progress').textContent=`${t.bonus?'✓ ':''}${t.upper} / 63`;
  const options=rolling||pendingResume?[]:scoreOptions(game);
  const best=options[0];
  const showBest=best?.gain>0;
  $('quick-score').hidden=!showBest;
  $('roll-status-detail').hidden=showBest;
  if(showBest){
    $('quick-score').dataset.preview=best.id;
    $('quick-name').textContent=best.name;
    $('quick-gain').textContent='+'+best.gain;
    $('quick-score').setAttribute('aria-label',`Highest now. Preview ${best.name} for ${best.gain} points`);
  }else if(best){
    $('roll-status-detail').textContent=game.rolls===3?'Choose a category to take a zero.':'No points yet. Roll again or take a zero.';
  }
  $('last-play').hidden=!lastPlay;
  document.querySelector('.tabletop-bottom').hidden=!!lastPlay;
  if(lastPlay)$('last-score').textContent=`${lastPlay.name} · +${t.total-totals(lastPlay.game).total}`;
  const choice=options.find(c=>c.id===selected);
  $('projected').hidden=!choice;
  $('projected').textContent=choice?`→ ${choice.total}`:'';
  if(choice){
    $('filled-count').textContent=`+${choice.gain} this turn`;
    const {points,upperBonus,extra,name,total}=choice;
    const breakdown=[`${points} pts`,upperBonus&&'+35 upper bonus',extra&&'+100 Yahtzee'].filter(Boolean).join(' ');
    const description=upperBonus||extra?breakdown:categories.find(c=>c.id===selected).hint;
    $('score-action').innerHTML=`<p class="selected-description" id="score-detail">${description}<span class="sr-only">. New total ${total}.</span></p><button id="confirm-score" aria-describedby="score-detail">${points===0?'Take a zero':`Score ${points} point${points===1?'':'s'}`} in ${name}</button>`;
  }else{
    const hint=done?'Your completed scorecard.':!game.rolls?'Roll the dice to begin.':scoreFilter==='used'?'These scores are locked.':'Choose a category to preview your new total.';
    const back='<button id="back-to-dice" class="score-back-button">Back to dice</button>';
    const actions=showBest&&scoreFilter!=='used'
      ?`<div class="score-shortcuts">${back}<button id="card-preview" data-preview="${best.id}"><span>Highest now</span>${best.name} <b>+${best.gain}</b> ›</button></div>`
      :back;
    $('score-action').innerHTML=`<p>${hint}</p>${actions}`;
  }
}

function render(){
  const t=totals(game),filled=categories.filter(c=>game.scores[c.id]!==null).length,done=completed();
  $('new-game').disabled=rolling||scoring;
  $('current-score').textContent=inlineCelebration?.displayTotal??t.total;$('total-score').textContent=inlineCelebration?.displayTotal??t.total;$('best-score').textContent=records.length?Math.max(...records.map(r=>r.score)):'—';$('round').textContent=Math.min(filled+1,13);$('filled-count').textContent=`${filled} of 13 filled`;
  $('bonus-count').textContent=`${t.upper} / 63`;$('bonus-fill').style.width=`${Math.min(t.upper/63*100,100)}%`;$('bonus-text').textContent=t.bonus?'Bonus earned: +35 points':`${Math.max(63-t.upper,0)} points to the +35 bonus`;
  $('extra-bonus').hidden=!game.extra;$('extra-bonus').textContent=`✧ Extra Yahtzee bonus +${game.extra}`;
  const displayedRoll=game.rolls+(rolling?1:0);
  $('roll-status-label').textContent=done?'Game complete':displayedRoll?`Roll ${displayedRoll} of 3`:'Ready to roll';
  $('roll-status-detail').textContent=done?'All 13 rounds scored':rolling?'Dice in motion…':!game.rolls?'3 rolls available this turn':game.rolls===3?'No rolls left — choose your score':`${3-game.rolls} roll${game.rolls===1?'s':''} left — hold dice or score now`;
  const needed=categories.filter(c=>game.scores[c.id]===null);
  $('needed-count').textContent=`${needed.length} left`;
  $('needed-list').innerHTML=needed.length===13?'<li>All 13 categories are open.</li>':needed.length?needed.map(c=>`<li data-needed="${c.id}">${c.name}</li>`).join(''):'<li>All categories filled. Nicely played!</li>';
  $('hold-hint').textContent=done?`Final score: ${t.total} points`:rolling?'Let the dice decide…':!game.rolls?'After rolling, tap dice to hold them':game.rolls===3?'No rolls left — choose your score':`${game.held.filter(Boolean).length} held · Tap dice to hold or release`;
  $('roll-label').textContent=done?'Play again':pendingResume?'Resume game':rolling?'Rolling…':game.rolls===3?'Rolls used':game.rolls?'Roll again':'Roll dice';
  $('roll').disabled=rolling||scoring||(!pendingResume&&!done&&(game.rolls>=3||(game.rolls>0&&game.held.every(Boolean))));
  $('choose-score').disabled=rolling||scoring||(!done&&(pendingResume||!game.rolls));
  $('choose-score').textContent=done?'View scores':'Choose score';
  $('view-scorecard').disabled=rolling||scoring;
  $('score-dialog-title').textContent=done?'Final scorecard':game.rolls?'Choose score':'Your scorecard';
  $('score-dialog-hint').textContent=done?'All 13 rounds complete. Well played.':!game.rolls?'Roll first to start scoring.':jokerHint()||(scoreFilter==='used'?'These categories are already used and locked.':scoreFilter==='all'?'Available categories can be chosen. Used ones are locked.':'Choose a remaining category, then confirm.');
  $('score-roll-number').textContent=done?'Game complete':game.rolls?`Roll ${game.rolls} of 3`:'Ready to roll';
  $('score-dice').setAttribute('aria-label',game.rolls||done?`Dice: ${game.dice.join(', ')}`:'Dice not rolled yet');
  $('score-dice').innerHTML=game.dice.map((value,i)=>`<span class="score-die-item" aria-hidden="true"><span class="score-mini-die ${game.held[i]?'mini-held':''}">${game.rolls||done?dieMarkup(value):'<span class="score-unrolled">?</span>'}</span><strong class="score-die-number">${game.rolls||done?value:'—'}</strong></span>`).join('');
  $('roll-progress').innerHTML=Array.from({length:3},(_,i)=>`<i class="${i+1===displayedRoll?'current':i<displayedRoll?'used':''}">${i+1}</i>`).join('');
  $('sound').innerHTML=`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M11 4 6 8H3v8h3l5 4z"/>${sound?'<path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>':'<path d="m16 9 6 6m0-6-6 6"/>'}</svg> Sound ${sound?'on':'off'}`;$('sound').setAttribute('aria-pressed',String(sound));$('sound').setAttribute('aria-label',`Sound ${sound?'on. Turn off':'off. Turn on'}`);
  renderDice();renderRows();
  renderTurn(t,done);
  renderInlineCelebration();
  if(!storageOK)$('save-note').textContent='Saving is unavailable in this browser. Keep this tab open to continue.';
}
function tone(freq=440,duration=.08,delay=0,type='sine',gain=.045){if(!sound)return;try{audioContext??=new (window.AudioContext||window.webkitAudioContext)();audioContext.resume().catch(()=>{});const o=audioContext.createOscillator(),g=audioContext.createGain(),at=audioContext.currentTime+delay;o.type=type;o.frequency.setValueAtTime(freq,at);g.gain.setValueAtTime(gain,at);g.gain.exponentialRampToValueAtTime(.001,at+duration);o.connect(g);g.connect(audioContext.destination);o.start(at);o.stop(at+duration);return o;}catch{}}
function randomDie(){const bytes=new Uint32Array(1);let n;do{crypto.getRandomValues(bytes);n=bytes[0];}while(n>=4294967292);return n%6+1;}
async function roll(){
  if(rolling||scoring)return;
  if(completed()){reset();return;}
  if(pendingResume){resumeGame();return;}
  if(game.rolls>=3||(game.rolls&&game.held.every(Boolean)))return;
  clearYahtzeeMoment();finishInlineCelebration?.(true);
  lastPlay=null;
  $('point-chip')?.remove();
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const result=game.dice.map((d,i)=>game.held[i]?d:randomDie());
  selected=null;rolling=true;$('announcement').textContent='';render();
  $('dice').classList.add('rolling');
  for(let i=0;i<8;i++)tone(130+i*45,.045,i*.085,'triangle',.035);
  tossDice($('dice'),game.dice,result,game.held,dieMarkup);
  await new Promise(r=>setTimeout(r,reducedMotion?150:1000));
  game.dice=result;game.rolls++;rolling=false;
  $('dice').classList.remove('rolling');persist();render();
  $('announcement').textContent=isYahtzee(game.dice)?'Yahtzee! Five matching dice. Choose a category to score.':`Roll ${game.rolls} of 3: ${game.dice.join(', ')}. ${3-game.rolls} rolls left.`;
  if(isYahtzee(game.dice)){startYahtzeeMoment();yahtzeeFanfare();celebrate();}
  if(game.rolls===3){
    if(isYahtzee(game.dice)){
      const winningGame=game,moment=yahtzeeMoment;
      pendingScorecard=setTimeout(()=>{
        pendingScorecard=null;
        if(game===winningGame&&yahtzeeMoment===moment&&game.rolls===3&&!document.hidden&&!$('modal').open)openScorecard();
      },6000);
    }else openScorecard();
  }
}
function openScorecard(previewId=null){
  if(rolling||scoring)return;
  if(pendingResume)resumeGame();
  clearHolidayShow();cancelPendingScorecard();
  finishInlineCelebration?.(false);
  selected=previewId;scoreFilter=completed()?'used':'remaining';render();
  if(!$('score-dialog').open)$('score-dialog').showModal();
  document.body.classList.add('score-open');
  $('score-scroll').scrollTop=0;
  if(selected)focusSelection();
}
function focusSelection(){
  document.querySelector('.score-row.selected').scrollIntoView({block:'nearest'});
  $('confirm-score').focus({preventScroll:true});
}
function closeScorecard(){
  if($('score-dialog').open)$('score-dialog').close();
  document.body.classList.remove('score-open');
}
function showModal(html){clearHolidayShow();cancelPendingScorecard();$('modal-content').innerHTML=html;if(!$('modal').open)$('modal').showModal();}
function rules(){showModal(`<div class="eyebrow">THE CLASSIC RULES</div><h2>A little refresher.</h2><ol><li><strong>Roll up to three times.</strong> Tap dice to hold or release them between rolls. You can score after any roll.</li><li><strong>Choose one category.</strong> Highest now previews the most points you can take this turn, including bonuses. You can choose any legal category instead. Confirm on the scorecard. Undo score restores your dice until you roll again, start over or leave this page. Each category can be used once, even if you take a zero.</li><li><strong>Play all 13 rounds.</strong> Your goal is the highest total. There’s no timer, so take your time.</li></ol><h3>How the scoring works</h3><p>Ones through Sixes: add only the matching dice. Reach 63 in the upper section to earn a 35-point bonus.</p><p>Three or Four of a kind: add all five dice if you have at least three or four matching dice. Full house: exactly three of one number and two of another for 25. Small straight: four consecutive numbers for 30. Large straight: five consecutive numbers for 40. Yahtzee: five matching dice for 50. Chance: add all five dice.</p><h3>Extra Yahtzees & the Joker rule</h3><p>Once your Yahtzee box is filled, another five of a kind must go in its matching upper box if that box is empty. Otherwise, use an open lower box: full house and straights receive their fixed scores. If all lower boxes are filled, take zero in an open upper box. Each extra Yahtzee adds 100 bonus points only if your Yahtzee box contains 50.</p><h3>Keep it close</h3><p>Your game, sound setting, and ten best completed scores are saved in this browser. They don’t sync between devices. Clearing this site’s data removes them.</p><button class="secondary-button" id="install-help">Add to your home screen ↗</button><div class="dialog-actions"><button class="primary-button" data-close>Let’s roll</button></div>`);}
function history(){showModal(`<div class="eyebrow">A LITTLE FRIENDLY COMPETITION</div><h2>Your personal bests.</h2>${records.length?`<ol class="record-list">${records.map((r,i)=>`<li><span>${i===0?'♜':'#'+(i+1)} &nbsp; ${new Date(r.date).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}</span><strong>${r.score}</strong></li>`).join('')}</ol>`:'<p>A clean slate, full of possibility. Finish your first game to put a score on the board.</p>'}<p>Saved on this device · Completed games only</p><div class="dialog-actions"><button class="primary-button" data-close>Back to the game</button></div>`);}
function reset(){$('point-chip')?.remove();clearYahtzeeMoment();finishInlineCelebration?.(true);closeScorecard();lastPlay=null;pendingResume=false;game=freshGame();selected=null;persist();render();$('announcement').textContent='A new game is ready. Click Roll to take your first roll.';$('modal').close();}
function requestReset(){if(rolling||scoring)return;if(!game.rolls&&!categories.some(c=>game.scores[c.id]!==null)){reset();return;}if(completed()){reset();return;}showModal('<div class="eyebrow">A FRESH START</div><h2>Start a new game?</h2><p>Your current game will be cleared. Your personal bests will stay safe.</p><div class="dialog-actions"><button class="secondary-button" data-close>Keep playing</button><button class="primary-button" id="reset-confirm">Start new game</button></div>');}
// commit creates a fresh game. Keep the prior turn and leaderboard until the next roll.
function undoScore(){
  if(!lastPlay||rolling||scoring)return;
  clearYahtzeeMoment();
  finishInlineCelebration?.(true);
  $('point-chip')?.remove();
  const previous=lastPlay;
  game=previous.game;
  records=previous.records;
  lastPlay=null;
  persist();
  $('announcement').textContent=`${previous.name} undone. Your dice and holds are restored.`;
  openScorecard(previous.id);
}

function confirmScore(){
  if(!selected||rolling||scoring)return;
  clearYahtzeeMoment();finishInlineCelebration?.(true);scoring=true;
  const id=selected,name=categories.find(c=>c.id===id).name,result=commit(game,id);
  const award=celebrationFor(game,result,id);
  const previousBest=records.length?Math.max(...records.map(r=>r.score)):-1;
  lastPlay={game,records:[...records],id,name};
  closeScorecard();game=result.game;selected=null;
  const final=totals(game).total;
  if(result.finished){
    records.push({score:final,date:new Date().toISOString()});
    records.sort((a,b)=>b.score-a.score);records=records.slice(0,10);
  }
  persist();scoring=false;render();
  if(award)playInlineCelebration(award);
  else{
    showPoints($('current-score'),result.points);
    tone(523,.12);tone(659,.16,.09);
  }
  if(result.finished){
    if(!award)celebrate();
    $('announcement').textContent=`${final>previousBest?'New personal best! ':''}Game complete. ${final} points, saved on this device.`;
  }else{
    $('announcement').textContent=award?`${award.title} ${award.award} points earned. Total ${final}. Ready for the next round.`:`${name}: ${result.points} points. Ready for the next round.`;
  }
  $('roll').focus({preventScroll:true});
}
function renderInlineCelebration(){
  const banner=$('score-celebration');
  banner.hidden=!inlineCelebration;
  document.querySelector('.anniversary-game').classList.toggle('has-bonus',!!inlineCelebration);
  document.querySelector('.roll-status').classList.toggle('has-award',!!inlineCelebration);
  document.querySelector('.stats').classList.toggle('score-counting',!!inlineCelebration&&!inlineCelebration.done);
  renderYahtzeeMoment();
  if(!inlineCelebration)return;
  $('inline-award-label').textContent=inlineCelebration.label;
  $('inline-award-points').textContent=`+${inlineCelebration.points}`;
  $('inline-award-total').textContent=inlineCelebration.displayTotal;
}
function playInlineCelebration(plan){
  finishInlineCelebration?.(true);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const awards=plan.steps.filter(s=>s.kind!=='score');
  const label=awards.length>1?'BONUS POINTS!':awards[0].kind==='upper'?'UPPER BONUS!':awards[0].label.toUpperCase();
  const state={...plan,displayTotal:reduced?plan.to:plan.from,label,points:plan.award,done:false};
  inlineCelebration=state;
  let stopped=false,frame=null;
  const timers=new Set();
  const total=value=>{
    if(inlineCelebration!==state)return;
    state.displayTotal=value;
    for(const id of ['current-score','total-score','inline-award-total'])$(id).textContent=value;
  };
  const later=(fn,ms)=>{const id=setTimeout(()=>{timers.delete(id);if(!stopped)fn();},ms);timers.add(id);};
  const finish=(clear=true)=>{
    if(stopped&&finishInlineCelebration!==finish)return;
    stopped=true;if(frame!==null)cancelAnimationFrame(frame);timers.forEach(clearTimeout);
    $('inline-award-points').getAnimations().forEach(a=>a.cancel());
    total(totals(game).total);state.done=true;state.label=label;state.points=plan.award;
    if(clear&&inlineCelebration===state){inlineCelebration=null;clearYahtzeeMoment();}
    if(finishInlineCelebration===finish)finishInlineCelebration=null;
    // A completed banner stays readable until the next roll or new game.
    if(!clear)finishInlineCelebration=finish;
    renderInlineCelebration();
  };
  finishInlineCelebration=finish;
  const yahtzeePoints=plan.steps.filter(s=>s.kind==='yahtzee').reduce((sum,s)=>sum+s.points,0);
  if(yahtzeePoints){startYahtzeeMoment(yahtzeePoints);yahtzeeFanfare();}
  render();
  if(yahtzeePoints)$('score-celebration').scrollIntoView({block:'nearest',behavior:'instant'});
  celebrate();
  const complete=()=>{
    total(plan.to);state.done=true;state.label=label;state.points=plan.award;renderInlineCelebration();
    [523,659,784,1047].forEach((frequency,i)=>tone(frequency,.2,i*.09,'sine',.045));
  };
  if(reduced){complete();return;}
  function stepAt(index){
    if(stopped||inlineCelebration!==state)return;
    if(index===plan.steps.length){complete();return;}
    const step=plan.steps[index],points=$('inline-award-points');
    if(step.kind!=='score'){
      state.label=step.kind==='upper'?'UPPER BONUS!':step.label.toUpperCase();state.points=step.points;
      renderInlineCelebration();
      points.getAnimations().forEach(a=>a.cancel());
      points.animate([{transform:'translateY(10px) scale(.85)',opacity:.4},{transform:'translateY(0) scale(1.08)',opacity:1},{transform:'translateY(0) scale(1)',opacity:1}],{duration:700,easing:'ease-out'});
    }
    tone(step.kind==='score'?440:660,.12,0,'triangle',.035);
    const start=performance.now(),duration=step.kind==='score'?700:step.kind==='yahtzee'?4000:2800;let lastTone=start;
    const tick=now=>{
      if(stopped||inlineCelebration!==state)return;
      const progress=Math.min(1,(now-start)/duration),eased=progress<.5?2*progress*progress:1-Math.pow(-2*progress+2,2)/2;
      total(step.from+Math.floor(step.points*eased));
      if(now-lastTone>260&&progress<.95){tone(460+progress*360,.045,0,'sine',.025);lastTone=now;}
      if(progress<1){frame=requestAnimationFrame(tick);return;}
      total(step.to);later(()=>stepAt(index+1),450);
    };
    frame=requestAnimationFrame(tick);
  }
  later(()=>stepAt(0),650);
}

// A celebration lives in the dice area; it never opens a dialog or awards points.
function stopYahtzeeFanfare(){
  for(const voice of yahtzeeVoices){try{voice.stop();}catch{}}
  yahtzeeVoices.clear();
}
function clearYahtzeeMoment(){
  clearHolidayShow();cancelPendingScorecard();
  yahtzeeMoment=null;stopYahtzeeFanfare();
  document.querySelector('.anniversary-game').classList.remove('is-yahtzee');
  document.querySelector('.scorecard-heading').classList.remove('has-yahtzee');
  document.querySelector('.score-roll-summary').classList.remove('yahtzee-roll');
  $('hold-hint').classList.remove('yahtzee-callout');
}
function startYahtzeeMoment(points=0){
  clearYahtzeeMoment();
  // Restart the finite burst for a newly rolled or confirmed Yahtzee.
  void document.querySelector('.anniversary-game').offsetWidth;
  yahtzeeMoment={points};renderYahtzeeMoment();
  if(!inlineCelebration)$('hold-hint').scrollIntoView({block:'nearest',behavior:'instant'});
}
function renderYahtzeeMoment(){
  const active=!!yahtzeeMoment,hint=$('hold-hint');
  document.querySelector('.anniversary-game').classList.toggle('is-yahtzee',active);
  hint.classList.toggle('yahtzee-callout',active);
  const scoringRoll=active&&!inlineCelebration&&game.rolls>0;
  document.querySelector('.scorecard-heading').classList.toggle('has-yahtzee',scoringRoll);
  document.querySelector('.score-roll-summary').classList.toggle('yahtzee-roll',scoringRoll);
  if(!active)return;
  const caption=yahtzeeMoment.points?`FIVE OF A KIND · +${yahtzeeMoment.points} POINTS`:'FIVE OF A KIND';
  if(hint.querySelector('.yahtzee-subtitle')?.textContent!==caption){
    hint.innerHTML=`<span class="holiday-win-scene" aria-hidden="true"></span><strong class="yahtzee-title">YAHTZEE!</strong><span class="yahtzee-subtitle">${caption}</span>`;
  }
  if(scoringRoll){$('score-dialog-title').textContent='YAHTZEE!';$('score-dialog-hint').textContent=jokerHint()||'Five matching dice! Choose your score.';}
}
function yahtzeeFanfare(){
  [523,659,784,1047,784,1047,1319,1568].forEach((frequency,i)=>{
    const voice=tone(frequency,i===7?.55:.22,i*.16,'triangle',.045);
    if(voice){yahtzeeVoices.add(voice);voice.onended=()=>yahtzeeVoices.delete(voice);}
  });
}

function clearHolidayShow(){
  clearTimeout(holidayShowTimer);holidayShowTimer=null;
  holidayShow?.remove();holidayShow=null;
}
function celebrate(){
  clearHolidayShow();
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const layer=document.createElement('div');layer.className='holiday-show';layer.setAttribute('aria-hidden','true');
  for(let i=0;i<28;i++){
    const angle=i/14*Math.PI*2,radius=28+(i%5)*4;
    const star=document.createElement('i');star.className='holiday-spark';
    star.style.cssText=`--burst-x:${Math.cos(angle)*radius}vw;--burst-y:${Math.sin(angle)*radius}vh;--spark-delay:${i<14?0:1.6}s;--spark-color:${i%2?'#fff6db':'#f4ce77'};`;
    layer.append(star);
  }
  for(let i=0;i<36;i++){
    const flake=document.createElement('span');flake.className='holiday-flurry';flake.textContent=i%3===0?'✦':'❄';
    flake.style.cssText=`left:${Math.random()*100}%;font-size:${12+Math.random()*14}px;--flake-delay:${Math.random()*1.2}s;--flake-time:${4.5+Math.random()*2}s;--flake-drift:${Math.random()*100-50}px;`;
    layer.append(flake);
  }
  document.body.append(layer);holidayShow=layer;
  holidayShowTimer=setTimeout(()=>{if(holidayShow===layer)clearHolidayShow();},8000);
}

function installHelp(){showModal(`<div class="eyebrow">YOUR FAVORITE GAME. ONE TAP AWAY.</div><h2>Make yourself at home.</h2><p>Open this game’s link on the phone or tablet where you want to play.</p><h3>iPhone or iPad</h3><p>Open in <strong>Safari</strong>, tap <strong>Share</strong> (the square with an arrow), choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>. You may need to tap “More” to find it.</p><h3>Android</h3><p>Open in <strong>Chrome</strong>, tap the <strong>⋮ menu</strong>, then <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p><h3>On a computer</h3><p>Chrome and Edge offer an install button in the address bar when installation is available.</p><p>After the first complete online visit, the game works offline. Play in the installed app to keep all its scores together.</p>${installPrompt?'<button class="primary-button" id="install-now">Install Lucky Roll</button>':''}<div class="dialog-actions"><button class="secondary-button" data-close>Got it</button></div>`);}
$('roll').addEventListener('click',roll);$('new-game').addEventListener('click',requestReset);$('rules').addEventListener('click',rules);$('history').addEventListener('click',history);$('sound').addEventListener('click',()=>{finishInlineCelebration?.(false);sound=!sound;if(!sound)stopYahtzeeFanfare();persist();render();tone(660,.08);});
$('quick-score').addEventListener('click',()=>openScorecard($('quick-score').dataset.preview));
$('undo-score').addEventListener('click',undoScore);
$('choose-score').addEventListener('click',()=>openScorecard());
$('score-filters').addEventListener('click',e=>{const button=e.target.closest('[data-score-filter]');if(!button)return;scoreFilter=button.dataset.scoreFilter;selected=null;render();$('score-scroll').scrollTop=0;});
$('view-scorecard').addEventListener('click',()=>openScorecard());
$('close-score').addEventListener('click',closeScorecard);
$('score-dialog').addEventListener('close',()=>document.body.classList.remove('score-open'));
function resumeGame(){
  pendingResume=false;
  render();
  $('announcement').textContent=game.rolls?`Saved game resumed. Roll ${game.rolls} of 3.`:'Ready to roll.';
  if($('roll').disabled)$('choose-score').focus({preventScroll:true});
}
$('dice').addEventListener('click',e=>{const b=e.target.closest('[data-die]');if(!b||rolling||!game.rolls||completed()||b.disabled)return;const i=Number(b.dataset.die);game.held[i]=!game.held[i];tone(game.held[i]?520:360,.05);
  persist();
  render();
  showHold($('dice').querySelector(`[data-die="${i}"]`),game.held[i]);
});
document.querySelector('.scorecard').addEventListener('click',e=>{
  const preview=e.target.closest('#card-preview');
  if(preview){
    selected=preview.dataset.preview;
    render();
    focusSelection();
    return;
  }
  const b=e.target.closest('[data-category]');if(b&&!b.disabled){selected=selected===b.dataset.category?null:b.dataset.category;render();if(selected)$('confirm-score').focus({preventScroll:true});}if(e.target.closest('#confirm-score'))confirmScore();if(e.target.closest('#back-to-dice'))closeScorecard();});
$('modal').addEventListener('click',async e=>{if(e.target.closest('[data-close],.close-modal'))$('modal').close();if(e.target.id==='reset-confirm')reset();if(e.target.id==='view-final-score'){$('modal').close();openScorecard();}if(e.target.id==='install-help')installHelp();if(e.target.id==='install-now'&&installPrompt){await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('modal').close();}});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
render();persist();
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').then(reg=>{if(reg.active)return;const worker=reg.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='activated'&&storageOK)$('save-note').innerHTML='✓ Saved on this device · Ready for offline play · <button class="install-link" id="install-note">Add to home screen</button>';});}).catch(()=>{}));}
$('save-note').addEventListener('click',e=>{if(e.target.closest('#install-note'))installHelp();});
if(storageOK)$('save-note').innerHTML='✓ Saved on this device · <button class="install-link" id="install-note">Add to home screen</button>';


