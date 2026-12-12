// Each pair of opposite faces adds to seven. Rotations are around the die's center.
const faces = [
  [0, 0], [90, 0], [0, 90], [0, -90], [-90, 0], [0, 180]
];
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function tossDice(tray, before, after, held, drawPips) {
  if (reduced()) return;
  const dice = [...tray.querySelectorAll('.die')];
  const widths = dice.map(d => d.offsetWidth);
  dice.forEach((die, i) => {
    if (held[i]) return;
    const size = widths[i];
    const delay = i * 32;
    const duration = 835;
    const direction = i % 2 ? -1 : 1;
    const [sx, sy] = faces[before[i]-1];
    const [ex, ey] = faces[after[i]-1];
    const pitch = 360 * direction - ex;
    const yaw = (i % 3 ? 360 : -360) - ey;
    const layer = document.createElement('span');
    layer.className = 'throw';
    layer.setAttribute('aria-hidden','true');
    layer.style.setProperty('--half', size / 2 + 'px');
    layer.innerHTML = '<span class="cast-shadow"></span><span class="cube">' +
      faces.map(([x,y],index) => `<span class="core" style="transform:rotateY(${y}deg) rotateX(${x}deg) translateZ(calc(var(--half) * .89))"></span><span class="facet" style="transform:rotateY(${y}deg) rotateX(${x}deg) translateZ(var(--half))">${drawPips(index+1)}</span>`).join('') +
      '</span>';
    die.after(layer);
    const cube = layer.lastElementChild;
    const frames = [];
    const shadows = [];
    const peaks = [0.34, 0.11, 0.025];
    const contacts = [0, 0.58, 0.86, 1];
    // Ballistic flight, then two smaller bounces. Reduce spin at each contact.
    for (let k = 0; k <= 50; k++) {
      const t = k/50;
      const j = t < contacts[1] ? 0 : t < contacts[2] ? 1 : 2;
      const u = (t - contacts[j]) / (contacts[j+1] - contacts[j]);
      const height = peaks[j] * 4 * u * (1-u);
      const turn = 1 - (1-t)**2.4;
      const x = pitch*turn - sx*(1-turn);
      const y = yaw*turn - sy*(1-turn);
      const z = [-4,3,0,-3,4][i] + direction * Math.sin(t*Math.PI*3) * (1-t) * 18;
      const scale = 1 - 0.31 * Math.sin(Math.PI * Math.pow(t,0.6));
      const drift = direction * 0.04 * Math.sin(2*Math.PI*t);
      frames.push({transform:`translate3d(${size*drift}px,${-size*height}px,${-size/2}px) scale3d(${scale},${scale},${scale}) rotateZ(${z}deg) rotateX(${x}deg) rotateY(${y}deg)`});
      shadows.push({opacity:0.65-height,transform:`translateX(${size*drift}px) scale(${1-height})`});
    }
    const timing = {delay,duration,fill:'both'};
    cube.animate(frames,timing);
    layer.firstElementChild.animate(shadows,timing);
    glints(layer, delay + duration*contacts[1], false);
  });
}

function glints(target, delay, held) {
  for (let k = 0; k < 6; k++) {
    const glint = document.createElement('i');
    glint.className = 'glint';
    glint.setAttribute('aria-hidden','true');
    const angle = (k+0.5)*Math.PI/3;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    glint.style.left = 50+dx*42+'%';
    glint.style.top = 50+dy*40+'%';
    target.append(glint);
    const sparkle = glint.animate([
      {opacity:0, transform:'scale(0)'},
      {opacity:1, transform:`translate(${dx*8}px,${dy*8}px) scale(1) rotate(30deg)`,offset:0.3},
      {opacity:0, transform:`translate(${dx*15}px,${dy*15-6}px) scale(0) rotate(80deg)`}
    ],{delay:delay+k*10,duration:held?420:310,fill:'both'});
    sparkle.onfinish=()=>glint.remove();
  }
}

export function showHold(die, held) {
  if (reduced()) return;
  const target = die.parentElement;
  target.animate([
    {transform:`translateY(${held?7:-7}px)`},
    {transform:`translateY(${held?-3:2}px)`,offset:0.5},
    {transform:'translateY(0)'}
  ],{duration:250,easing:'ease-out'});
  if(held) glints(die,0,true);
}

// Short, non-blocking feedback on ordinary turns. Bonuses retain their own count-up.
export function showPoints(score, points) {
  if(reduced() || !points) return;
  const chip = document.createElement('span');
  chip.id='point-chip';
  chip.textContent='+'+points;
  chip.setAttribute('aria-hidden','true');
  score.after(chip);
  const pop = chip.animate([
    {opacity:0,transform:'translateY(18px) scale(.6)'},
    {opacity:1,transform:'translateY(-3px) scale(1.08)',offset:.18},
    {opacity:1,transform:'translateY(0)',offset:.35},
    {opacity:1,transform:'translateY(0)',offset:.73},
    {opacity:0,transform:'translateY(-10px)'}
  ],{duration:1300,easing:'ease-out'});
  pop.onfinish=()=>chip.remove();
  score.animate([{transform:'scale(1)'},{transform:'scale(1.12)'},{transform:'scale(1)'}],{duration:360});
}
