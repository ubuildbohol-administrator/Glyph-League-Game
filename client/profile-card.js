import { QRCode, QRErrorCorrectLevel } from './vendor/qr.js';
import { skinHues, styles } from './records.js';

const W = 1600, H = 1000;
const cream = '#fff5dd', gold = '#f8d79a';

export function inviteURL(code) {
  const url = new URL('/', location.origin);
  url.searchParams.set('invite', code);
  return url.href;
}

export function groupCode(code) {
  return code.match(/.{4}/g).join(' ');
}

function metal(c, y, h, silver = false) {
  const g = c.createLinearGradient(0,y,0,y+h);
  const colors = silver ? ['#b6c7cc','#ffffff','#c0cec9','#fff9e5'] :
    ['#986436','#ffe0a0','#fff7d8','#c48d46','#ffdf93'];
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
}

function label(c, value, x, y, size, font, color, spacing=0, align='left', limit=W) {
  c.save();
  c.font=size+'px '+font;
  c.textAlign=align;
  c.textBaseline='middle';
  c.letterSpacing=spacing+'px';
  c.shadowColor='#000e12';
  c.shadowBlur=10;
  c.shadowOffsetY=4;
  c.fillStyle=color;
  c.fillText(value,x,y,limit);
  c.restore();
}

function line(c, path, color, width=2, fill=false) {
  const shape=new Path2D(path);
  if(fill) {
    c.fillStyle=color;
    c.fill(shape);
  } else {
    c.strokeStyle=color;
    c.lineWidth=width;
    c.stroke(shape);
  }
}

function crest(c,x,y) {
  c.save();
  c.translate(x,y);
  const foil=metal(c,-70,140);
  c.strokeStyle=foil;
  c.lineWidth=3;
  for(const r of [48,55]) {
    c.beginPath();
    c.arc(0,0,r,0,2*Math.PI);
    c.stroke();
  }
  line(c,'M0 -73L40 0L0 73L-40 0Z M0 -54L28 0L0 54L-28 0Z',foil,3);
  line(c,'M0 -41L19 0L0 41L-19 0Z','#38e8d4',1,true);
  line(c,'M0 -38L7 -6L64 0L7 6L0 38L-7 6L-64 0L-7 -6Z',cream,1,true);
  c.restore();
}

function border(c) {
  for(const inset of [24,32]) {
    c.beginPath();
    c.roundRect(inset,inset,W-2*inset,H-2*inset,62-inset);
    c.strokeStyle=inset===24?'#f1c983cc':'#ffe59963';
    c.lineWidth=inset===24?2.5:1.6;
    c.stroke();
  }
  for (const x of [0,W]) for(const y of [0,H]) {
    c.save();
    c.translate(x,y);
    c.scale(x?-1:1,y?-1:1);
    line(c,'M24 187L32 159V107L107 32H159L187 24 M32 122L122 32 M54 54L81 62L62 81Z',gold);
    line(c,'M48 48L64 57L59 59L57 64Z M76 76L99 84L84 99Z',gold,1,true);
    c.restore();
  }
}

function chip(c) {
  c.save();
  c.translate(103,331);
  c.beginPath();
  c.roundRect(0,0,208,154,26);
  const fill=c.createLinearGradient(20,0,176,154);
  ['#a47a47','#ffe9ac','#bd924a','#fff0bf','#bf9250'].forEach((v,i)=>fill.addColorStop(i/4,v));
  c.fillStyle=fill;
  c.fill();
  c.strokeStyle='#fff1bd';
  c.lineWidth=3;
  c.stroke();
  c.clip();
  for(let i=0;i<154;i+=4) {
    c.fillStyle='#47270e21';
    c.fillRect(0,i,210,1);
  }
  const paths='M0 53H60L88 20V0 M0 101H60L88 134V154 M60 53V101 M148 53V101 M208 53H148L120 20V0 M208 101H148L120 134V154 M60 77H0 M148 77H208 M88 20H120 M88 134H120 M104 35L130 77L104 119L78 77Z';
  line(c,paths,'#553817',3.4);
  line(c,'M104 46L108 72L124 77L108 82L104 108L100 82L84 77L100 72Z','#725332',1,true);
  c.restore();
}

// Trace the scarf, hood, sleeves and layered cloak in card coordinates. Keep
// the environment, foil, typography and QR outside the costume treatment.
function costume(c, art, skin) {
  if (!skin || !styles[skin]) return;
  const robes = new Path2D(`
    M1140 393 Q1165 351 1173 356 Q1188 358 1197 406
    L1221 428 1223 451 1242 464 1265 460 1275 476 1243 486 1225 529
    L1205 492 1224 587 1230 663 1207 706 1178 692 1120 740
    Q1089 752 1045 731 L998 762 959 769 920 776 878 797 857 790
    Q840 845 791 795 L759 784 833 745 Q795 760 773 713
    Q754 733 717 702 Q685 685 638 707 Q705 627 794 641 L845 611
    Q822 552 968 564 Q1039 552 1061 519
    Q1023 543 969 524 L936 545 894 539 864 575 805 601 743 610 769 577
    L679 585 Q617 616 569 565 L598 567 Q551 504 500 541 Q459 540 398 581
    Q449 534 497 525 Q545 493 586 523 Q602 551 636 567
    L650 546 607 505 627 506 Q608 449 542 450 Q500 477 478 452
    Q453 439 410 479 Q457 429 513 444 Q498 412 435 415
    Q490 403 508 441 L541 442 Q630 392 725 458 Q763 498 801 503
    Q871 452 1010 490 L1050 475 978 476 Q1002 461 1047 473
    Q1080 473 1108 431 Q1128 415 1140 393 Z`);
  c.save();
  c.clip(robes);
  if ('filter' in c) {
    c.filter='hue-rotate('+skinHues[skin]+'deg) saturate(1.3) brightness(1.12)';
    c.drawImage(art,0,0,W,H);
    c.filter='none';
  }
  // Tint the ivory folds too, which have little hue of their own.
  c.globalCompositeOperation='color';
  c.globalAlpha='filter' in c ? .67 : .85;
  const dye=c.createLinearGradient(620,500,1210,645);
  dye.addColorStop(0, ['','#fa6412','#c060ff','#326cff','#ffcf27'][skin]);
  dye.addColorStop(1, styles[skin][1]);
  c.fillStyle=dye;
  c.fillRect(380,350,900,500);
  c.globalCompositeOperation='soft-light';
  c.globalAlpha=.55;
  c.fillRect(380,350,900,500);
  c.restore();
}

function background(c, art, back, skin) {
  c.beginPath();
  c.roundRect(0,0,W,H,64);
  c.clip();
  c.drawImage(art,0,0,W,H);
  costume(c,art,skin);
  const shade=c.createLinearGradient(0,450,0,1000);
  shade.addColorStop(0,'#02081000');
  shade.addColorStop(1,'#010813da');
  c.fillStyle=shade;
  c.fillRect(0,0,W,H);
  if(back) {
    c.fillStyle='#03121dda';
    c.fillRect(0,0,W,H);
  }
  border(c);
  crest(c,162,154);
  label(c,'GLYPH',248,134,93,'Crown',metal(c,82,96),5);
  label(c,'PROFILE',255,201,30,'JostBold',cream,15);
}

function front(c,p) {
  chip(c);
  label(c,'PEAK WPM',102,603,34,'JostBold',gold,6);
  label(c,p.peak ? String(p.peak.wpm) : '—',94,716,157,'JostBold',metal(c,630,165),0);
  line(c,'M104 807H484L493 801L502 807L493 813L484 807H660','#e3c48a',2);
  label(c,p.name,102,880,68,'JostBold',metal(c,840,80,true),2,'left',1020);
  label(c,'DEBIT',1494,795,36,'JostBold',cream,5,'right');
  c.save();
  c.translate(1488,883);
  c.transform(1,0,-.22,1,0,0);
  label(c,'VISA',0,0,116,'JostBold',metal(c,-61,122,true),1,'right');
  c.restore();
}

function invite(c,code) {
  const qr=new QRCode(0,QRErrorCorrectLevel.M);
  qr.addData(inviteURL(code));
  qr.make();
  const n=qr.getModuleCount(), scale=Math.floor(422/(n+8)), side=scale*(n+8);
  c.save();
  c.translate(1284-Math.floor(side/2),519-Math.floor(side/2));
  c.fillStyle='#fffaf0';
  c.fillRect(0,0,side,side);
  c.strokeStyle=gold;
  c.lineWidth=3;
  c.strokeRect(-11,-11,side+22,side+22);
  c.fillStyle='#04121c';
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    if(qr.isDark(y,x)) c.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
  }
  c.restore();
  label(c,'SCAN TO ADD',1284,791,34,'JostBold',gold,5,'center');
}

function back(c,p) {
  const {code,cvc,expires}=p.card;
  const expiry=new Date(expires).toLocaleDateString('en-GB',{
    day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'
  }).toUpperCase();
  label(c,'PLAYER CODE',103,370,33,'JostBold',gold,6);
  label(c,groupCode(code),98,470,94,'monospace',metal(c,414,113,true),3,'left',900);
  line(c,'M106 553H974 M106 562H718','#ddbd8170');
  label(c,'VALID THRU',103,631,30,'JostBold',gold,5);
  label(c,expiry,102,714,55,'JostBold',cream,2);
  label(c,'CVC',703,631,30,'JostBold',gold,6);
  label(c,cvc || '••••',701,714,65,'monospace',cream,5);
  invite(c,code);
  label(c,p.name,102,873,49,'JostBold',cream,1,'left',865);
  label(c,'IN-GAME USE ONLY',1284,882,25,'JostBold','#eddab6',4,'center');
}

// The exported PNG and the interactive faces share the same raster and QR grid.
export async function profileCard(player) {
  const art=new Image();
  art.src='/art/menu/profile.webp';
  await Promise.all([art.decode(),document.fonts.load('90px Crown'),document.fonts.load('60px JostBold')]);
  // A server left running across an update may still lack card numbers.
  // Show the actual front until it restarts, without inventing an invite.
  return (player.card ? [front,back] : [front]).map((paint,i)=>{
    const canvas=document.createElement('canvas');
    canvas.width=W;
    canvas.height=H;
    const c=canvas.getContext('2d');
    background(c,art,i===1,player.skin);
    paint(c,player);
    return canvas;
  });
}


// Measure the stationary hit area, not the transformed artwork. Coalesce
// pointer events and let CSS settle the card without an idle animation loop.
function hologram(button, tilt) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, x, y;
  function paint() {
    frame = 0;
    const box = button.getBoundingClientRect();
    if (!box.width || !box.height || motion.matches) return;
    const u = Math.max(0, Math.min(1, (x-box.left)/box.width));
    const v = Math.max(0, Math.min(1, (y-box.top)/box.height));
    tilt.style.setProperty('--mx', u*100+'%');
    tilt.style.setProperty('--my', v*100+'%');
    tilt.style.setProperty('--pitch', (0.5-v)*22+'deg');
    tilt.style.setProperty('--yaw', (u-0.5)*28+'deg');
    tilt.classList.add('lit');
  }
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    tilt.classList.remove('lit');
  }
  button.onpointerenter = button.onpointermove = event => {
    if (event.pointerType === 'touch' || motion.matches) return;
    x = event.clientX;
    y = event.clientY;
    if (!frame) frame = requestAnimationFrame(paint);
  };
  button.onpointerleave = button.onpointercancel = reset;
}

// Load the artwork and encoder only when the profile is opened.
export async function mountCard(container, player, reduced) {
  const [front,back]=await profileCard(player);
  if(!container.isConnected) return;
  const flip=document.createElement(back ? 'button' : 'div');
  if (back) flip.type='button';
  else flip.setAttribute('role','img');
  flip.className='glyph-pass';
  const tilt=document.createElement('span');
  const faces=document.createElement('span');
  tilt.className='pass-tilt';
  faces.className='pass-faces';
  for (const canvas of back ? [front, back] : [front]) {
    const face=document.createElement('span');
    face.className='pass-face';
    const foil=document.createElement('span');
    foil.className='pass-foil';
    const spectrum=document.createElement('span');
    spectrum.className='pass-spectrum';
    foil.append(spectrum);
    face.append(canvas,foil);
    faces.append(face);
  }
  tilt.append(faces);
  flip.append(tilt);
  if (!reduced) hologram(flip,tilt);
  const controls=document.createElement('div');
  controls.className='pass-controls';
  const turn=document.createElement(back ? 'button' : 'small');
  const save=document.createElement('button');
  save.type='button';
  if (back) turn.type='button';
  save.className='outline';
  turn.className=back ? 'link' : 'fine';
  controls.append(turn,save);
  let reverse=false;
  function update() {
    flip.classList.toggle('show-back',reverse);
    flip.setAttribute('aria-label',reverse ?
      'Player code '+groupCode(player.card.code)+', expires '+new Date(player.card.expires).toISOString().slice(0,10)+
      (player.card.cvc ? ', CVC '+player.card.cvc : '')+'. Show front' :
      player.name+', '+styles[player.skin ?? 0][0]+' wizard, peak WPM '+(player.peak?.wpm ?? 'unranked')+(back ? '. Show friend invite' : ''));
    turn.textContent=!back ? 'Restart the game server to enable invites.' : reverse ? 'Show front' : 'Flip for friend QR';
    save.textContent=reverse?'Save back':'Save front';
  }
  if (back) flip.onclick=turn.onclick=()=>{ reverse=!reverse; update(); };
  save.onclick=()=>{
    const a=document.createElement('a');
    a.href=(reverse?back:front).toDataURL('image/png');
    a.download='Glyph-'+player.name+(reverse?'-back.png':'-front.png');
    a.click();
  };
  if(reduced) flip.classList.add('still');
  update();
  container.replaceChildren(flip,controls);
}
