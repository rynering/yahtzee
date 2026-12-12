import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {chromium} from 'playwright';
import {freshGame} from '../dist/engine.mjs';

const root=resolve('dist'),scope='/yahtzee/';
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(!url.pathname.startsWith(scope)){res.writeHead(404).end();return;}
    const path=resolve(root,decodeURIComponent(url.pathname.slice(scope.length))||'index.html');
    if(!path.startsWith(root+sep)){res.writeHead(403).end();return;}
    const body=await readFile(path);res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream'}).end(body);
  }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}${scope}`;
let browser;
await mkdir('artifacts/screenshots',{recursive:true});
try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
  // A third roll with a small straight, all categories still open.
  for(const [width,height] of [[320,568],[375,667],[390,726],[393,793],[430,873]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'});
    await page.route('https://fonts.googleapis.com/**',route=>route.abort());
    const game={...freshGame(),dice:[4,1,2,2,3],held:[true,true,true,false,true],rolls:3};
    await page.addInitScript(game=>localStorage.setItem('lucky-roll-v1',JSON.stringify({game,sound:false})),game);
    await page.goto(origin);
    await page.locator('#roll').tap();
    await page.locator('#choose-score').tap();
    assert.ok(await page.locator('#score-filters').isHidden());
    await page.locator('[data-category="small"]').tap();
    assert.equal(await page.locator('#projected').innerText(),'→ 30');
    assert.equal(await page.locator('.score-row').count(),13);
    assert.ok(await page.locator('.score-row').evaluateAll(rows=>{
      const bounds=document.querySelector('#score-scroll').getBoundingClientRect();
      return rows.every(row=>{
        const rect=row.getBoundingClientRect();
        return rect.height>=44&&rect.top>=bounds.top-1&&rect.bottom<=bounds.bottom+1&&row.scrollWidth<=row.clientWidth+1;
      });
    }),`all 13 choices should be readable at ${width}×${height}`);
    await page.screenshot({path:`artifacts/screenshots/first-turn-${width}.png`});
    await page.locator('#confirm-score').tap();
    assert.equal(await page.locator('#current-score').textContent(),'30');
    await page.locator('#undo-score').tap();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('lucky-roll-v1')).game),game);
    await page.close();
    console.log(`PASS ${width}×${height}: all 13 first-turn choices, touch selection, scoring and undo.`);
  }
  for(const viewport of [{width:320,height:568},{width:390,height:844},{width:1280,height:1000}]){
    const context=await browser.newContext({viewport,reducedMotion:'reduce',serviceWorkers:'block'});
    await context.route('https://fonts.googleapis.com/**',route=>route.abort());
    const saved=freshGame();saved.dice=[2,3,4,5,6];saved.rolls=2;saved.scores.ones=0;saved.scores.twos=6;saved.scores.yahtzee=50;
    await context.addInitScript(state=>localStorage.setItem('lucky-roll-v1',JSON.stringify(state)),{game:saved,sound:false,records:[]});
    const page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
    try{
      await page.goto(origin,{waitUntil:'networkidle'});
      await page.getByRole('button',{name:'Resume game',exact:true}).click();
      assert.equal(await page.locator('#express').evaluate(e=>e.getAnimations({subtree:true}).length),0);
      assert.equal(await page.locator('#quick-gain').textContent(),'+40');
      await page.locator('#quick-score').click();
      assert.equal(await page.locator('.score-row.selected').getAttribute('data-category'),'large');
      assert.equal(await page.locator('#projected').textContent(),'→ 96');
      assert.equal(await page.locator('#current-score').textContent(),'56');
      await page.locator('#close-score').click();
      const roundLayout=await page.locator('#round').evaluate(e=>{
        const original=e.textContent;e.textContent='13';
        const line=e.parentElement,box=line.getBoundingClientRect();
        const metrics={height:box.height,overflow:line.scrollWidth>line.clientWidth+1};
        e.textContent=original;return metrics;
      });
      assert.ok(roundLayout.height<40&&!roundLayout.overflow,'the full round counter must fit on one line, including round 13');
      assert.equal(await page.locator('#needed-count').innerText(),'10 left');
      assert.equal(await page.locator('[data-needed]').count(),10);
      assert.equal(await page.locator('[data-needed="ones"], [data-needed="twos"], [data-needed="yahtzee"]').count(),0,'used categories, including zeroes, must not appear in the roll reminder');
      assert.equal(await page.locator('[data-needed="threes"], [data-needed="fours"], [data-needed="four"]').count(),3);
      const reminder=await page.locator('#needed-list').boundingBox(),dice=await page.locator('#dice').boundingBox();
      assert.ok(reminder.y+reminder.height<=dice.y,'remaining categories must sit above the dice');
      assert.ok(await page.locator('#needed-list').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'reminder must wrap without horizontal overflow');
      assert.ok(await page.locator('#needed-list').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=14),'reminder text must remain readable');
      await checkContrast(page,[['.brand','body'],['.needed-list','.tray'],['.hold-hint','.tray'],['#roll','#roll'],['#choose-score','#choose-score'],['#new-game','#new-game'],['#current-score','.stats'],['.stat-label','.stats'],['.save-note','body'],['.die .pip.visible','.die','backgroundColor']]);
      const tabletop=await page.evaluate(()=>{
        const screen=document.querySelector('.tabletop-frame').getBoundingClientRect();
        const score=document.querySelector('.stats').getBoundingClientRect();
        const dice=document.querySelector('#dice').getBoundingClientRect();
        const controls=document.querySelector('.turn-actions').getBoundingClientRect();
        const die=document.querySelector('.die').getBoundingClientRect();
        return {screenBottom:screen.bottom,scoreTop:score.top,screenTop:screen.top,diceBottom:dice.bottom,controlsTop:controls.top,die:die.width,overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.ok(tabletop.scoreTop>=tabletop.screenTop&&tabletop.diceBottom<=tabletop.screenBottom&&tabletop.controlsTop>=tabletop.screenBottom,'scores and dice must fit inside the table frame, with controls below');
      assert.ok(tabletop.die>=42&&!tabletop.overflow,'leather surround must preserve readable dice and fit the screen');
      await checkDiceAppearance(page,'.die');
      assert.ok(await page.locator('.holiday-bulb').count()>=16,'Christmas lights should surround the frame');
      assert.equal(await page.locator('.holiday-lights').evaluate(e=>getComputedStyle(e).pointerEvents),'none','decorations must not intercept controls');
      assert.equal(await page.locator('.holiday-bulb').first().evaluate(e=>e.getAnimations().length),0,'reduced motion must keep the ambient Christmas lights still');
      await page.screenshot({path:`artifacts/screenshots/roll-reminder-${viewport.width}.png`});
      await page.locator('[data-die="0"]').click();
      assert.equal(await page.locator('[data-die="0"]').getAttribute('aria-pressed'),'true');
      await page.screenshot({path:`artifacts/screenshots/held-dice-${viewport.width}.png`});
      await page.locator('[data-die="0"]').click();
      await page.getByRole('button',{name:'Choose score',exact:true}).click();
      await page.waitForSelector('#score-dialog[open]');
      assert.equal(await page.locator('#score-dice').getAttribute('aria-label'),'Dice: 2, 3, 4, 5, 6');
      await checkDiceAppearance(page,'.score-mini-die');
      assert.equal(await page.locator('.score-row').count(),10,'remaining filter must hide all used categories');
      assert.equal(await page.locator('.score-die-number,.scorecard-bulb,.category-status,.points-label').count(),0);
      assert.ok(await page.locator('.score-row,#close-score,[data-score-filter]').evaluateAll(nodes=>nodes.every(e=>e.getBoundingClientRect().height>=44)));
      assert.equal(await page.locator('.state-used').count(),0);
      const metrics=await page.evaluate(()=>({
        width:innerWidth,pageWidth:document.documentElement.scrollWidth,
        font:parseFloat(getComputedStyle(document.querySelector('.row-title')).fontSize),
        die:document.querySelector('.score-mini-die').getBoundingClientRect().width,
        pip:document.querySelector('.score-mini-die .pip.visible').getBoundingClientRect().width,
        listHeight:document.querySelector('#score-scroll').clientHeight,
        fullRows:[...document.querySelectorAll('.score-row')].filter(e=>{const a=e.getBoundingClientRect(),b=document.querySelector('#score-scroll').getBoundingClientRect();return a.top>=b.top&&a.bottom<=b.bottom;}).length,
        rowOverflow:[...document.querySelectorAll('.score-row')].some(e=>e.scrollWidth>e.clientWidth+1),
        dialogOverflow:document.querySelector('#score-dialog').scrollWidth>document.querySelector('#score-dialog').clientWidth+1
      }));
      assert.ok(metrics.font>=16,'category text must stay readable');
      assert.ok(metrics.die>=30,'compact dice must stay readable');
      assert.ok(metrics.pip>=5,'die pips must stay readable');
      assert.ok(metrics.listHeight>=180&&metrics.fullRows>=(viewport.width===320?8:10),'the score choices must fit below the pinned dice: '+JSON.stringify(metrics));
      assert.ok(metrics.pageWidth<=metrics.width&&!metrics.rowOverflow&&!metrics.dialogOverflow,JSON.stringify(metrics));
      const before=await page.locator('#score-dice').boundingBox();
      await page.locator('#score-scroll').evaluate(e=>e.scrollTop=e.scrollHeight);
      const after=await page.locator('#score-dice').boundingBox();
      assert.ok(Math.abs(before.y-after.y)<1,'dice must remain fixed while categories scroll');
      const diceBox=await page.locator('#score-dice').boundingBox();
      assert.ok(diceBox.y>=0&&diceBox.y+diceBox.height<viewport.height,'dice must remain on screen');
      await page.locator('#score-filter-used').click();
      assert.equal(await page.locator('.state-used').count(),3);
      assert.equal(await page.locator('.score-row:enabled').count(),0);
      const usedZero=page.locator('[data-category="ones"]');
      assert.match(await usedZero.innerText(),/✓/);
      assert.match(await usedZero.getAttribute('aria-label'),/already used/);
      assert.match(await usedZero.locator('.score-value').innerText(),/^0/,'a scratched zero must remain visibly used');
      await page.locator('#score-filter-all').click();
      assert.equal(await page.locator('.score-row').count(),13);
      assert.equal(await page.locator('.state-used').count(),3);
      assert.equal(await page.locator('.state-open').count(),10);
      await checkContrast(page,[['.state-open .row-title','.state-open'],['.state-used .row-title','.state-used'],['.state-used .score-value','.state-used'],['.score-mini-die .pip.visible','.score-mini-die','backgroundColor'],['.state-open .score-value','.state-open'],['.state-open .score-value.zero','.state-open'],['#score-dialog-title','.scorecard-heading'],['#total-score','.scorecard-total'],['.section-heading','.section-heading']]);
      await page.screenshot({path:`artifacts/screenshots/scorecard-${viewport.width}.png`});
      await page.locator('[data-category="full"]').click();
      assert.match(await page.locator('#confirm-score').innerText(),/Take a zero/);
      await checkContrast(page,[['.selected .row-title','.selected'],['.selected .score-value','.selected'],['#confirm-score','#confirm-score']]);
      assert.ok(await page.locator('#confirm-score').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight&&e.offsetHeight>=44),'confirmation must stay tappable');
      await page.locator('#close-score').click();
      await page.getByRole('button',{name:'Choose score',exact:true}).click();
      await page.locator('[data-category="chance"]').click();
      assert.equal(await page.locator('[data-needed="chance"]').count(),1,'previewing a score must not remove the reminder');
      await page.getByRole('button',{name:'Score 20 points in Chance',exact:true}).click();
      await page.waitForSelector('#score-dialog',{state:'hidden'});
      assert.equal(await page.locator('#roll-status-label').innerText(),'Ready to roll');
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lucky-roll-v1')).game.scores.chance),20);
      assert.equal(await page.locator('#needed-count').innerText(),'9 left');
      await page.locator('#undo-score').click();
      assert.equal(await page.locator('#current-score').textContent(),'56');
      assert.equal(await page.locator('#score-roll-number').textContent(),'Roll 2 of 3');
      assert.equal(await page.locator('#projected').textContent(),'→ 76');
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lucky-roll-v1')).game.scores.chance),null);
      await page.locator('#confirm-score').click();
      assert.equal(await page.locator('[data-needed="chance"]').count(),0,'confirmed categories must leave the reminder');
      await page.getByRole('button',{name:'Roll dice',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('#roll-status-label').textContent==='Roll 1 of 3'&&!document.querySelector('#roll').disabled);
      assert.ok(await page.locator('#undo-score').isHidden());
      await page.getByRole('button',{name:'Roll again',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('#roll-status-label').textContent==='Roll 2 of 3'&&!document.querySelector('#roll').disabled);
      await page.getByRole('button',{name:'Roll again',exact:true}).click();
      await page.waitForSelector('#score-dialog[open]');
      assert.equal(await page.locator('#score-roll-number').innerText(),'Roll 3 of 3');
      if(await page.locator('#card-preview').isVisible()){
        const previewId=await page.locator('#card-preview').getAttribute('data-preview');
        await page.locator('#card-preview').click();
        assert.equal(await page.locator('.score-row.selected').getAttribute('data-category'),previewId);
        assert.ok(await page.locator('#confirm-score').isVisible());
      }
      assert.deepEqual(errors,[]);
      console.log(`PASS ${viewport.width}×${viewport.height}: compact dice, readable text, used and remaining categories, pinned dice, zero preview, scoring, and third-roll opening.`);
    }catch(e){await page.screenshot({path:`artifacts/screenshots/failure-${viewport.width}.png`});throw e;}
    finally{await context.close();}
  }
  // Sample the physical frame throughout actual dice motion, including while scrolled down.
  for(const viewport of [{width:320,height:568},{width:390,height:844},{width:430,height:932},{width:1280,height:1000}]){
    const context=await browser.newContext({viewport,reducedMotion:'no-preference',serviceWorkers:'block'});
    await context.route('https://fonts.googleapis.com/**',r=>r.abort());
    await context.addInitScript(()=>{
      localStorage.setItem('lucky-roll-v1',JSON.stringify({sound:false,records:[]}));
      let next=0;
      Object.defineProperty(crypto,'getRandomValues',{value:array=>{array[0]=(next++)%6;return array;}});
    });
    const page=await context.newPage();page.setDefaultTimeout(15000);
    try{
      await page.goto(origin,{waitUntil:'networkidle'});
      assert.ok(await page.locator('#express').evaluate(e=>e.getAnimations().length>0));
      for(let turnRoll=1;turnRoll<=2;turnRoll++){
        if(turnRoll===2)await page.locator('[data-die="0"]').click();
        await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
        await page.locator('#roll').scrollIntoViewIfNeeded();
        const before=await page.evaluate(()=>{
          const measure=()=>{
            const frame=document.querySelector('.anniversary-game').getBoundingClientRect();
            const lights=document.querySelector('.holiday-lights').getBoundingClientRect();
            const controls=document.querySelector('.turn-actions').getBoundingClientRect();
            return {height:frame.height,top:frame.top+scrollY,bottom:frame.bottom+scrollY,lightsTop:lights.top+scrollY,lightsBottom:lights.bottom+scrollY,controlsTop:controls.top+scrollY,scroll:scrollY};
          };
          window.__rollFrameSamples=[];window.__watchRollFrame=true;
          const sample=()=>{
            if(!window.__watchRollFrame)return;
            window.__rollFrameSamples.push({...measure(),rolling:document.querySelector('#dice').classList.contains('rolling')});
            requestAnimationFrame(sample);
          };
          window.__measureRollFrame=measure;requestAnimationFrame(sample);return measure();
        });
        await page.locator('#roll').click();
        const toss=await page.evaluate(()=>({
          faces:document.querySelectorAll('.cube .facet').length,
          held:document.querySelectorAll('.is-held .throw').length,
          spins:[...document.querySelectorAll('.cube')].every(e=>e.getAnimations().length===1)
        }));
        assert.deepEqual(toss,{faces:turnRoll===1?30:24,held:0,spins:true});
        await page.waitForFunction(n=>document.querySelector('#roll-status-label').textContent===`Roll ${n} of 3`&&!document.querySelector('#choose-score').disabled,turnRoll);
        assert.equal(await page.locator('.throw').count(),0);
        assert.deepEqual(await page.locator('#dice .die').evaluateAll(dice=>dice.map(el=>el.querySelectorAll('.pip.visible').length)),turnRoll===1?[1,2,3,4,5]:[1,6,1,2,3]);
        const {samples,after}=await page.evaluate(()=>{window.__watchRollFrame=false;return {samples:window.__rollFrameSamples,after:window.__measureRollFrame()};});
        assert.ok(samples.filter(s=>s.rolling).length>=10,'check the frame during multiple animated frames');
        const changes=[...samples,after].map(sample=>Object.fromEntries(Object.keys(before).map(key=>[key,Math.abs(sample[key]-before[key])])));
        assert.ok(changes.every(change=>Object.values(change).every(delta=>delta<=1)),`the border, lights, buttons, and scroll position must stay fixed during roll ${turnRoll} at ${viewport.width}: `+JSON.stringify({before,after,max:Object.fromEntries(Object.keys(before).map(key=>[key,Math.max(...changes.map(c=>c[key]))]))}));
      }
      await page.screenshot({path:`artifacts/screenshots/steady-frame-${viewport.width}.png`});
      console.log(`PASS steady frame ${viewport.width}: first and second rolls, held dice, cleared messages, fixed border and lights, and stable scrolling.`);
    }catch(e){await page.screenshot({path:`artifacts/screenshots/failure-steady-${viewport.width}.png`});throw e;}
    finally{await context.close();}
  }
  // Force a real first/third-roll Yahtzee, rather than only restoring a winning fixture.
  for(const viewport of [{width:320,height:568},{width:390,height:844}]){
    const context=await browser.newContext({viewport,reducedMotion:'no-preference',serviceWorkers:'block'});
    await context.route('https://fonts.googleapis.com/**',r=>r.abort());
    await context.addInitScript(()=>{
      localStorage.setItem('lucky-roll-v1',JSON.stringify({sound:false,records:[]}));
      Object.defineProperty(crypto,'getRandomValues',{value:array=>array.fill(3)});
      window.__audioNotes=0;
      const create=AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator=function(...args){window.__audioNotes++;return create.apply(this,args);};
    });
    const page=await context.newPage();page.setDefaultTimeout(15000);
    try{
      await page.goto(origin,{waitUntil:'networkidle'});
      await page.getByRole('button',{name:'Roll dice',exact:true}).click();
      await page.waitForSelector('.yahtzee-title');
      assert.equal(await page.locator('.yahtzee-title').innerText(),'YAHTZEE!');
      assert.ok(await page.locator('.yahtzee-title').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=40),'a rolled Yahtzee needs a large callout');
      assert.ok(await page.locator('.is-yahtzee .dice .die-wrap').first().evaluate(e=>e.getAnimations().length>0),'winning dice must animate');
      assert.ok(await page.locator('.holiday-bulb').first().evaluate(e=>e.getAnimations().length>0),'a rolled Yahtzee must trigger the Christmas lights');
      assert.ok(await page.locator('.dice-festival').isVisible(),'the big Christmas lights must appear directly around the winning dice');
      assert.ok(await page.locator('.marquee-bulb').count()>=16);
      assert.ok(await page.locator('.holiday-win-scene').isVisible(),'Santa should accompany the winning title');
      assert.ok(await page.locator('.holiday-spark').count()>=20&&await page.locator('.holiday-flurry').count()>=30,'a win must trigger the large starburst and snow shower');
      assert.equal(await page.locator('.holiday-show').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
      assert.equal(await page.locator('#current-score').innerText(),'0','celebrating a roll must not award points before confirmation');
      assert.equal(await page.evaluate(()=>window.__audioNotes),0,'a muted winning roll must stay silent');
      assert.equal(await page.locator('dialog[open]').count(),0);
      await page.waitForTimeout(1300);
      await page.screenshot({path:`artifacts/screenshots/yahtzee-rolled-${viewport.width}.png`});
      if(viewport.width===390){
        await page.waitForTimeout(4200);
        assert.ok(await page.locator('.yahtzee-title').isVisible(),'the callout must remain readable after the burst ends');
      }
      await page.getByRole('button',{name:'Choose score',exact:true}).click();
      assert.equal(await page.locator('#score-dialog-title').innerText(),'YAHTZEE!');
      assert.equal(await page.locator('.holiday-show').count(),0,'scoring must clear particles from in front of the scorecard');
      assert.equal(await page.locator('.score-mini-die').count(),5);
      assert.ok(await page.locator('#score-dice').evaluate(e=>e.getBoundingClientRect().bottom<innerHeight),'the winning dice must remain visible in the scorecard');
      await page.screenshot({path:`artifacts/screenshots/yahtzee-scorecard-${viewport.width}.png`});
      await page.locator('#close-score').click();
      await page.getByRole('button',{name:'Roll again',exact:true}).click();
      await page.waitForFunction(()=>!document.querySelector('#roll').disabled);
      await page.getByRole('button',{name:'Roll again',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('#roll-status-label').textContent==='Roll 3 of 3'&&!document.querySelector('#choose-score').disabled);
      const thirdRollReady=Date.now();
      assert.equal(await page.locator('#score-dialog').isVisible(),false,'a third-roll Yahtzee must celebrate on the dice screen first');
      await page.waitForTimeout(3000);
      assert.equal(await page.locator('#score-dialog').isVisible(),false,'the scorecard must not interrupt the celebration');
      assert.ok(await page.locator('.yahtzee-title').isVisible());
      await page.screenshot({path:`artifacts/screenshots/yahtzee-third-roll-${viewport.width}.png`});
      if(viewport.width===320){
        await page.getByRole('button',{name:'Choose score',exact:true}).click();
        assert.ok(Date.now()-thirdRollReady<5500,'Choose score must skip the remaining wait');
        await page.locator('#close-score').click();
        await page.waitForTimeout(3500);
        assert.equal(await page.locator('#score-dialog').isVisible(),false,'a manually closed scorecard must not reopen when the old timer expires');
        await page.getByRole('button',{name:'Choose score',exact:true}).click();
      }else{
        await page.waitForSelector('#score-dialog[open]');
        assert.ok(Date.now()-thirdRollReady>=5600,'the full celebration must be visible before automatic scoring');
      }
      assert.equal(await page.locator('#score-roll-number').innerText(),'Roll 3 of 3');
      assert.equal(await page.locator('#score-dialog-title').innerText(),'YAHTZEE!','the scorecard keeps the winning callout after the celebration');
      await page.locator('[data-category="yahtzee"]').click();
      await page.locator('#confirm-score').click();
      await page.waitForSelector('.yahtzee-callout');
      assert.match(await page.locator('.yahtzee-subtitle').innerText(),/\+50 POINTS/);
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lucky-roll-v1')).game.scores.yahtzee),50);
      await page.getByRole('button',{name:'New game',exact:true}).click();
      await page.getByRole('button',{name:'Start new game',exact:true}).click();
      assert.equal(await page.locator('.is-yahtzee').count(),0,'starting over must clear the win effects');
      assert.ok(await page.locator('.holiday-bulb').first().evaluate(e=>e.getAnimations().every(a=>a.animationName==='holiday-idle-glow')),'starting over must return the lights to their gentle idle animation');
      assert.equal(await page.locator('.holiday-show').count(),0,'starting over must clear the holiday shower');
      assert.equal(await page.locator('.dice-festival').isVisible(),false);
      console.log(`PASS Yahtzee moment ${viewport.width}: immediate large callout, animated dice, muted fanfare, persistent text, third-roll celebration delay, manual skip, and clean restart.`);
    }catch(e){await page.screenshot({path:`artifacts/screenshots/failure-moment-${viewport.width}.png`});throw e;}
    finally{await context.close();}
  }
  // Restarting during the delay must never open a scorecard in the new game.
  {
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
    await context.route('https://fonts.googleapis.com/**',r=>r.abort());
    const g=freshGame();g.rolls=2;g.dice=[4,4,4,4,4];
    await context.addInitScript(game=>{
      localStorage.setItem('lucky-roll-v1',JSON.stringify({game,sound:false,records:[]}));
      Object.defineProperty(crypto,'getRandomValues',{value:array=>array.fill(3)});
    },g);
    const page=await context.newPage();
    try{
      await page.goto(origin,{waitUntil:'networkidle'});
      await page.getByRole('button',{name:'Resume game',exact:true}).click();
      await page.getByRole('button',{name:'Roll again',exact:true}).click();
      await page.waitForSelector('.yahtzee-title');
      assert.equal(await page.locator('#score-dialog').isVisible(),false);
      await page.getByRole('button',{name:'New game',exact:true}).click();
      await page.getByRole('button',{name:'Start new game',exact:true}).click();
      await page.waitForTimeout(6300);
      assert.equal(await page.locator('#score-dialog').isVisible(),false,'the old third-roll timer must not open a new-game scorecard');
      assert.equal(await page.locator('#roll-status-label').innerText(),'Ready to roll');
      assert.equal(await page.locator('#current-score').innerText(),'0');
      console.log('PASS third-roll restart: pending scoring is cancelled, including with reduced motion.');
    }finally{await context.close();}
  }
  const awardCases=[
    {name:'yahtzee',width:390,height:844,id:'yahtzee',dice:[4,4,4,4,4],scores:{},total:50,award:50,motion:'no-preference'},
    {name:'upper',width:320,height:568,id:'sixes',dice:[6,6,6,1,2],scores:{ones:3,twos:6,threes:9,fours:12,fives:15},total:98,award:35,motion:'no-preference'},
    {name:'extra-yahtzee',width:390,height:844,id:'fives',dice:[5,5,5,5,5],scores:{yahtzee:50},total:175,award:100,motion:'no-preference'},
    {name:'combined',width:320,height:568,id:'sixes',dice:[6,6,6,6,6],scores:{ones:3,twos:6,threes:9,fours:12,fives:15,yahtzee:50},total:260,award:135,motion:'no-preference',interrupt:'new-game'},
    {name:'reduced-motion',width:390,height:844,id:'yahtzee',dice:[3,3,3,3,3],scores:{},total:50,award:50,motion:'reduce'},
    {name:'final-round',width:390,height:844,id:'yahtzee',dice:[2,2,2,2,2],scores:Object.fromEntries(['ones','twos','threes','fours','fives','sixes','three','four','full','small','large','chance'].map(k=>[k,0])),total:50,award:50,motion:'no-preference',finished:true},
    {name:'sound-on',width:390,height:844,id:'yahtzee',dice:[6,6,6,6,6],scores:{},total:50,award:50,motion:'no-preference',interrupt:'roll',sound:true}
  ];
  for(const spec of awardCases){
    const context=await browser.newContext({viewport:{width:spec.width,height:spec.height},reducedMotion:spec.motion,serviceWorkers:'block'});
    await context.route('https://fonts.googleapis.com/**',r=>r.abort());
    const g=freshGame();g.rolls=1;g.dice=spec.dice;Object.assign(g.scores,spec.scores);
    const oldTotal=Object.values(g.scores).reduce((n,v)=>n+(v||0),0);
    await context.addInitScript(state=>{
      localStorage.setItem('lucky-roll-v1',JSON.stringify(state));
      window.__audioNotes=0;
      const create=AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator=function(...args){window.__audioNotes++;return create.apply(this,args);};
    },{game:g,sound:!!spec.sound,records:[]});
    const page=await context.newPage();page.setDefaultTimeout(15000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    try{
      await page.goto(origin,{waitUntil:'networkidle'});
      await page.getByRole('button',{name:'Resume game',exact:true}).click();
      await page.getByRole('button',{name:'Choose score',exact:true}).click();
      await page.locator(`[data-category="${spec.id}"]`).click();
      assert.equal(await page.locator('#projected').textContent(),`→ ${spec.total}`);
      if(spec.name==='combined'){
        assert.match(await page.locator('#score-detail').textContent(),/30 pts \+35 upper bonus \+100 Yahtzee/);
        assert.equal(await page.locator('#quick-gain').textContent(),'+165');
      }
      const awardStarted=Date.now();
      await page.locator('#confirm-score').click();
      await page.waitForSelector('#score-dialog',{state:'hidden'});
      await page.waitForSelector('#score-celebration',{state:'visible'});
      assert.equal(await page.locator('dialog[open]').count(),0,'an award must not open a modal or obscure the game');
      assert.equal(await page.locator('#bonus-dialog').count(),0);
      assert.ok(await page.locator('.christmas-game').evaluate(e=>e.classList.contains('has-bonus')),'every bonus must light the frame');
      const lightAnimations=await page.locator('.holiday-bulb').first().evaluate(e=>e.getAnimations().length);
      assert.ok(spec.motion==='reduce'?lightAnimations===0:lightAnimations>0,'bonus lights must animate with sound off and stay steady for reduced motion');
      assert.ok(await page.locator('.dice-festival').isVisible(),'every bonus should light up the dice marquee');
      assert.equal(await page.locator('.holiday-show').count(),spec.motion==='reduce'?0:1,'bonuses should launch a snow-and-star show while respecting reduced motion');
      const isYahtzeeAward=spec.name!=='upper';
      assert.equal(await page.locator('.is-yahtzee').count(),isYahtzeeAward?1:0,'only Yahtzee awards get the big dice celebration');
      if(isYahtzeeAward)assert.ok(await page.locator('.yahtzee-title').isVisible());
      assert.ok(await page.locator('#inline-award-points').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=36),'added points must be prominent');
      assert.ok(await page.locator('#score-celebration').evaluate(e=>getComputedStyle(e).color===getComputedStyle(e.querySelector('#inline-award-points')).color&&getComputedStyle(e).color===getComputedStyle(e.querySelector('#inline-award-total')).color),'award numbers must retain dark, readable text on gold');
      assert.ok(await page.locator('#roll').isEnabled(),'the player can roll while the points animate');
      assert.ok(await page.locator('#new-game').isEnabled());
      const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucky-roll-v1')));
      const sum=Object.values(stored.game.scores).reduce((n,v)=>n+(v||0),0)+stored.game.extra+(Object.values(stored.game.scores).slice(0,6).reduce((n,v)=>n+(v||0),0)>=63?35:0);
      assert.equal(sum,spec.total,'the real score must already be saved');
      const awardBox=await page.locator('#score-celebration').boundingBox(),diceBox=await page.locator('#dice').boundingBox(),rollBox=await page.locator('#roll').boundingBox();
      assert.ok(awardBox.y>=0&&awardBox.y+awardBox.height<=spec.height,'in-place award must stay on screen');
      assert.ok(diceBox.y>=0&&diceBox.y+diceBox.height<=awardBox.y,'the scored dice remain visible above the award');
      assert.ok(awardBox.y+awardBox.height<=rollBox.y,'the award must not cover the Roll button');
      for(let i=0;i<5;i++)assert.match(await page.locator(`[data-die="${i}"]`).getAttribute('aria-label'),new RegExp(`: ${spec.dice[i]}\\.`),'the roll screen must retain the dice that earned the award');
      if(spec.motion==='reduce'){
        assert.equal(await page.locator('#inline-award-total').innerText(),String(spec.total));
        assert.equal(await page.locator('#inline-award-points').evaluate(e=>e.getAnimations().length),0);
        assert.equal(await page.locator('#current-score').evaluate(e=>e.getAnimations().length),0);
        assert.equal(await page.locator('.anniversary-game').evaluate(e=>e.getAnimations({subtree:true}).length),0,'reduced motion must disable all Yahtzee movement');
      }else{
        await page.waitForFunction(({from,to})=>{const n=Number(document.querySelector('#inline-award-total').textContent);return n>from&&n<to;},{from:oldTotal,to:spec.total});
      }
      assert.ok(await page.evaluate(()=>document.querySelector('#current-score').textContent===document.querySelector('#inline-award-total').textContent),'the in-place tally and main score stay in sync');
      if(['yahtzee','upper','combined'].includes(spec.name))await page.screenshot({path:`artifacts/screenshots/inline-award-${spec.name}.png`});
      const notes=await page.evaluate(()=>window.__audioNotes);
      assert.ok(spec.sound?notes>0:notes===0,'inline award audio must follow the sound toggle');
      if(spec.interrupt==='new-game'){
        await page.getByRole('button',{name:'New game',exact:true}).click();
        await page.getByRole('button',{name:'Start new game',exact:true}).click();
        await page.waitForTimeout(1800);
        assert.equal(await page.locator('#current-score').innerText(),'0');
        assert.equal(await page.locator('#score-celebration').isVisible(),false,'restart must cancel the previous count-up');
        assert.equal(await page.locator('#needed-count').innerText(),'13 left');
      }else if(spec.interrupt==='roll'){
        await page.getByRole('button',{name:'Roll dice',exact:true}).click();
        await page.waitForFunction(()=>!document.querySelector('#roll').disabled);
        assert.equal(await page.locator('#score-celebration').isVisible(),false);
        assert.equal(await page.locator('#current-score').innerText(),String(spec.total),'starting another roll must settle the correct total');
      }else{
        await page.waitForFunction(to=>document.querySelector('#inline-award-total').textContent===String(to)&&!document.querySelector('.stats').classList.contains('score-counting'),spec.total);
        assert.equal(await page.locator('#inline-award-points').innerText(),'+'+spec.award);
        if(spec.name==='yahtzee')assert.ok(Date.now()-awardStarted>=3400,'keep the readable count-up timing');
        if(spec.name==='yahtzee'||spec.motion==='reduce'){
          await page.waitForTimeout(1800);
          assert.ok(await page.locator('#score-celebration').isVisible(),'award remains readable until the player starts another roll');
        }
        assert.equal(await page.locator('#current-score').innerText(),String(spec.total));
        if(spec.finished){
          assert.equal(stored.records[0].score,spec.total);
          assert.equal(await page.locator('dialog[open]').count(),0,'a final-round award remains on the current screen too');
          assert.equal(await page.locator('#needed-count').innerText(),'0 left');
          await page.locator('#undo-score').click();
          assert.equal(await page.locator('#best-score').textContent(),'—');
          assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lucky-roll-v1')).records.length),0);
          await page.locator('#confirm-score').click();
          assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lucky-roll-v1')).records.length),1);
          await page.getByRole('button',{name:'Play again',exact:true}).click();
          assert.equal(await page.locator('#current-score').innerText(),'0');
          assert.equal(await page.locator('#score-celebration').isVisible(),false);
        }else{
          await page.locator('#view-scorecard').click();
          assert.equal(await page.locator('#total-score').innerText(),String(spec.total));
          await page.locator('#close-score').click();
          assert.ok(await page.locator('#score-celebration').isVisible());
        }
      }
      assert.deepEqual(errors,[]);
      console.log(`PASS inline award ${spec.name}: no popup, readable dice and points, live controls, correct saved total, and safe interruptions.`);
    }catch(e){await page.screenshot({path:`artifacts/screenshots/failure-inline-${spec.name}.png`});throw e;}
    finally{await context.close();}
  }
  const offline=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await offline.route('https://fonts.googleapis.com/**',route=>route.abort());
  const page=await offline.newPage();
  await page.goto(origin,{waitUntil:'networkidle'});
  await page.evaluate(()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Offline installation timed out')),20000))]));
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await offline.setOffline(true);await page.reload();
  assert.equal(await page.locator('#roll-status-label').innerText(),'Ready to roll');
  await page.screenshot({path:'artifacts/screenshots/game-ready.png'});
  assert.ok(await page.locator('#roll').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight),'the ready screen must keep Roll visible on a standard phone');
  await page.getByRole('button',{name:'Roll dice',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('#choose-score').disabled);
  await page.getByRole('button',{name:'Choose score',exact:true}).click();
  await page.waitForSelector('#score-dialog[open]');
  assert.equal(await page.locator('.score-mini-die').count(),5);
  await page.locator('#close-score').click();
  await page.locator('[data-die="0"]').click();
  const beforeSave=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucky-roll-v1')).game);
  await page.reload();
  await page.locator('#new-game').click();
  await page.getByRole('button',{name:'Keep playing'}).click();
  await page.getByRole('button',{name:'Resume game'}).click();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('lucky-roll-v1')).game),beforeSave);
  assert.equal(await page.locator('[data-die="0"]').getAttribute('aria-pressed'),'true');
  await page.locator('#quick-score').click();
  await page.locator('#confirm-score').click();
  await page.locator('#undo-score').click();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('lucky-roll-v1')).game),beforeSave);
  await offline.close();
  console.log('PASS offline: cached game loads, rolls, and opens the scorecard.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}

async function checkContrast(page,pairs){
  const readings=await page.evaluate(pairs=>{
    const luminance=(color,backdrop='rgb(255, 255, 255)')=>{
      const channels=color.match(/[\d.]+/g).map(Number),base=backdrop.match(/[\d.]+/g).slice(0,3).map(Number);
      const alpha=channels.length>3?channels[3]:1;
      const rgb=channels.slice(0,3).map((v,i)=>(v*alpha+base[i]*(1-alpha))/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
    };
    return pairs.map(([text,surface,property='color',backgroundPseudo=null])=>{
      const foreground=getComputedStyle(document.querySelector(text))[property];
      // Use the lowest contrast across all background stops for either text polarity.
      const style=backgroundPseudo?getComputedStyle(document.querySelector(surface),backgroundPseudo):getComputedStyle(document.querySelector(surface));
      const stops=style.backgroundImage.match(/rgba?\([^)]+\)/g);
      const a=luminance(foreground);
      const ratios=(stops||[style.backgroundColor]).map(background=>{
        const b=luminance(background,style.backgroundColor);
        return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      });
      return {text,ratio:Math.min(...ratios)};
    });
  },pairs);
  for(const {text,ratio} of readings)assert.ok(ratio>=4.5,`${text} must retain readable contrast (got ${ratio.toFixed(2)}:1)`);
}


async function checkDiceAppearance(page,selector){
  const appearance=await page.locator(selector).first().evaluate(e=>{
    const color=getComputedStyle(e).backgroundColor.match(/[\d.]+/g).slice(0,3).map(Number);
    const pip=getComputedStyle(e.querySelector('.pip.visible'));
    return {color,pip:pip.backgroundColor,round:pip.borderRadius};
  });
  assert.ok(appearance.color[0]>appearance.color[1]*2&&appearance.color[0]>appearance.color[2]*2,'dice must have red faces');
  assert.equal(appearance.pip,'rgb(255, 255, 255)','dice must have white pips');
  assert.equal(appearance.round,'50%','dice pips must be round');
}

