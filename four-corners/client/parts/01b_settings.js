/* ---------- settings (saved in this browser) ---------- */
const DEFAULT_KEYS={p1:{fwd:'KeyW',back:'KeyS',left:'KeyA',right:'KeyD',sl:'KeyQ',sr:'KeyE',atk:'KeyF',dash:'Space'},p2:{fwd:'ArrowUp',back:'ArrowDown',left:'ArrowLeft',right:'ArrowRight',sl:'Comma',sr:'Period',atk:'Enter',dash:'ShiftRight'}};
const SET=Object.assign({vol:0.8,music:0.5,sfx:0.9,sens:1,camDist:1,pixel:3,skipCine:false,shadows:false,floors:5,dmgNums:true,shake:true,fx:!(window.matchMedia&&matchMedia('(pointer:coarse)').matches),p1Scheme:'mouse',keys:null},(()=>{try{return JSON.parse(localStorage.getItem('fc-settings')||'{}')||{};}catch(e){return {};}})());
SET.keys={p1:Object.assign({},DEFAULT_KEYS.p1,SET.keys&&SET.keys.p1),p2:Object.assign({},DEFAULT_KEYS.p2,SET.keys&&SET.keys.p2)};
if(![2,3,4].includes(SET.pixel))SET.pixel=3;
function saveSettings(){try{localStorage.setItem('fc-settings',JSON.stringify(SET));}catch(e){}}
const ACTIONS=[['fwd','Forward'],['back','Back'],['left','Left'],['right','Right'],['sl','Alt left'],['sr','Alt right'],['atk','Attack'],['dash','Dash']];
const KEY_NAMES={Space:'Space',ShiftRight:'Right Shift',ShiftLeft:'Left Shift',ControlLeft:'Left Ctrl',ControlRight:'Right Ctrl',AltLeft:'Left Alt',AltRight:'Right Alt',Enter:'Enter',NumpadEnter:'Num Enter',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",BracketLeft:'[',BracketRight:']',Backslash:'\\',Minus:'-',Equal:'=',Backquote:'`',Tab:'Tab',Backspace:'Backspace',CapsLock:'Caps Lock'};
function keyLabel(c){if(!c)return '—';if(KEY_NAMES[c])return KEY_NAMES[c];if(c.startsWith('Key'))return c.slice(3);if(c.startsWith('Digit'))return c.slice(5);if(c.startsWith('Numpad'))return 'Num '+c.slice(6);return c;}
const kl=(p,a)=>keyLabel(SET.keys[p][a]);
function isMapped(code){for(const p of ['p1','p2'])for(const a in SET.keys[p])if(SET.keys[p][a]===code)return true;return false;}
