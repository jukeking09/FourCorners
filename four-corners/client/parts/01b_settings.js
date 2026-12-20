/* ---------- settings (saved in this browser) ---------- */
const DEFAULT_KEYS={p1:{fwd:'KeyW',back:'KeyS',left:'KeyA',right:'KeyD',sl:'KeyZ',sr:'KeyC',atk:'KeyF',dash:'Space',sk1:'KeyQ',sk2:'KeyE',pot1:'Digit1',pot2:'Digit2',bag:'KeyI'},p2:{fwd:'ArrowUp',back:'ArrowDown',left:'ArrowLeft',right:'ArrowRight',sl:'Comma',sr:'Period',atk:'Enter',dash:'ShiftRight',sk1:'KeyK',sk2:'KeyL',pot1:'Digit9',pot2:'Digit0',bag:'KeyP'}};
const SET=Object.assign({autoPot:false,autoEquip:true,keysV:0,vol:0.8,music:0.5,sfx:0.9,sens:1,camDist:1,pixel:3,skipCine:false,shadows:false,floors:5,dmgNums:true,shake:true,fx:!(window.matchMedia&&matchMedia('(pointer:coarse)').matches),p1Scheme:'mouse',keys:null},(()=>{try{return JSON.parse(localStorage.getItem('fc-settings')||'{}')||{};}catch(e){return {};}})());
SET.keys={p1:Object.assign({},DEFAULT_KEYS.p1,SET.keys&&SET.keys.p1),p2:Object.assign({},DEFAULT_KEYS.p2,SET.keys&&SET.keys.p2)};
/* v2 keys: Q and E are skills now, so old saved strafe keys on Q/E move to Z/C; any other clash keeps the new action's default free */
if((SET.keysV|0)<2){SET.keysV=2;const k=SET.keys.p1;if(k.sl==='KeyQ')k.sl='KeyZ';if(k.sr==='KeyE')k.sr='KeyC';
  for(const p of ['p1','p2'])for(const a of ['sk1','sk2','pot1','pot2','bag']){const c=SET.keys[p][a];for(const p2 of ['p1','p2'])for(const b in SET.keys[p2])if(!(p2===p&&b===a)&&SET.keys[p2][b]===c&&!['sk1','sk2','pot1','pot2','bag'].includes(b))SET.keys[p2][b]=DEFAULT_KEYS[p2][b]===c?'':SET.keys[p2][b];}}
SET.keys.p1.bag2='KeyB';
if(![2,3,4].includes(SET.pixel))SET.pixel=3;
/* graphics quality: one setting for everything visual (default Low on touch devices, Medium on desktop); auto quality may cap it lower for a session */
const GFX_TIERS=['low','medium','high','ultra'];let GFX_CAP=3;
if(!GFX_TIERS.includes(SET.gfx))SET.gfx=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)?'low':'medium';
function gfxI(){return Math.max(0,Math.min(GFX_TIERS.indexOf(SET.gfx),GFX_CAP));}
function gfxDerive(){const i=gfxI();SET.fx=i>=1;SET.shadows=i>=2;}
gfxDerive();
function saveSettings(){try{localStorage.setItem('fc-settings',JSON.stringify(SET));}catch(e){}}
const ACTIONS=[['fwd','Forward'],['back','Back'],['left','Left'],['right','Right'],['sl','Alt left'],['sr','Alt right'],['atk','Attack'],['dash','Dash'],['sk1','Skill 1'],['sk2','Skill 2'],['pot1','Health potion'],['pot2','Mana potion'],['bag','Backpack']];
const KEY_NAMES={Space:'Space',ShiftRight:'Right Shift',ShiftLeft:'Left Shift',ControlLeft:'Left Ctrl',ControlRight:'Right Ctrl',AltLeft:'Left Alt',AltRight:'Right Alt',Enter:'Enter',NumpadEnter:'Num Enter',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",BracketLeft:'[',BracketRight:']',Backslash:'\\',Minus:'-',Equal:'=',Backquote:'`',Tab:'Tab',Backspace:'Backspace',CapsLock:'Caps Lock'};
function keyLabel(c){if(!c)return '—';if(KEY_NAMES[c])return KEY_NAMES[c];if(c.startsWith('Key'))return c.slice(3);if(c.startsWith('Digit'))return c.slice(5);if(c.startsWith('Numpad'))return 'Num '+c.slice(6);return c;}
const kl=(p,a)=>keyLabel(SET.keys[p][a]);
function isMapped(code){for(const p of ['p1','p2'])for(const a in SET.keys[p])if(SET.keys[p][a]===code)return true;return false;}
