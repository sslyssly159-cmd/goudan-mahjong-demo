/* GouDan Mahjong core engine v0.1
 * Pure rules/state helpers. No network or UI dependencies.
 * Tile IDs: m1-m9 (万), s1-s9 (条), p1-p9 (筒), E/S/W/N/C/F/P (字牌).
 */
(function(root){
"use strict";
const SUITS=["m","s","p"], HONORS=["E","S","W","N","C","F","P"];
const ALL_TILES=SUITS.flatMap(s=>Array.from({length:9},(_,i)=>s+(i+1))).concat(HONORS);
const clone=x=>JSON.parse(JSON.stringify(x));
function assert(ok,msg){if(!ok)throw new Error(msg);}
function createWall(){return ALL_TILES.flatMap(id=>[id,id,id,id]);}
function shuffle(array,rng=Math.random){const a=array.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function sortHand(hand){return hand.slice().sort((a,b)=>ALL_TILES.indexOf(a)-ALL_TILES.indexOf(b));}
function validTile(id){return ALL_TILES.includes(id);}
function countTiles(hand){const c=Object.fromEntries(ALL_TILES.map(t=>[t,0]));for(const t of hand){assert(validTile(t),"无效牌："+t);c[t]++;assert(c[t]<=4,"同一张牌不能超过四张："+t);}return c;}
function dealFour(rng=Math.random, dealer=0){const wall=shuffle(createWall(),rng),hands=[[],[],[],[]];for(let n=0;n<13;n++)for(let step=0;step<4;step++)hands[(dealer+step)%4].push(wall.pop());hands[dealer].push(wall.pop());return{wall,hands:hands.map(sortHand),dealer,turn:dealer};}
function dealTwo(rng=Math.random,dealer=0){const wall=shuffle(createWall(),rng),hands=[[],[]];for(let n=0;n<13;n++)for(let step=0;step<2;step++)hands[(dealer+step)%2].push(wall.pop());hands[dealer].push(wall.pop());return{wall,hands:hands.map(sortHand),dealer,turn:dealer};}
function isSevenStarLan(hand,melds=[]){
 if(melds.length!==0||hand.length!==14)return false;
 const c=countTiles(hand);
 if(!HONORS.every(t=>c[t]===1))return false;
 const nums=hand.filter(t=>!HONORS.includes(t));
 if(nums.length!==7||new Set(nums).size!==7)return false;
 for(const suit of SUITS){const ranks=nums.filter(t=>t[0]===suit).map(t=>Number(t[1])).sort((a,b)=>a-b);for(let i=0;i<ranks.length;i++)for(let j=i+1;j<ranks.length;j++)if(ranks[j]-ranks[i]<3)return false;}
 return true;
}
function canMeldAll(counts,needed,allowSequences=true){
 if(needed===0)return Object.values(counts).every(n=>n===0);
 const first=ALL_TILES.find(t=>counts[t]>0);if(!first)return false;
 if(counts[first]>=3){counts[first]-=3;if(canMeldAll(counts,needed-1,allowSequences))return true;counts[first]+=3;}
 if(allowSequences&&SUITS.includes(first[0])){const r=Number(first[1]),b=first[0];if(r<=7&&counts[b+(r+1)]>0&&counts[b+(r+2)]>0){counts[first]--;counts[b+(r+1)]--;counts[b+(r+2)]--;if(canMeldAll(counts,needed-1,allowSequences))return true;counts[first]++;counts[b+(r+1)]++;counts[b+(r+2)]++;}}
 return false;
}
function isStandardWin(hand,melds=[]){
 const needed=4-melds.length;if(needed<0||hand.length!==needed*3+2)return false;
 const c=countTiles(hand);
 for(const t of ALL_TILES)if(c[t]>=2){c[t]-=2;const ok=canMeldAll(c,needed,true);c[t]+=2;if(ok)return true;}
 return false;
}
function isSevenPairs(hand,melds=[]){if(melds.length||hand.length!==14)return false;const c=countTiles(hand);return ALL_TILES.reduce((n,t)=>n+(c[t]===2?1:0),0)===7;}
function checkWin(hand,melds=[]){return{win:isSevenStarLan(hand,melds)||isSevenPairs(hand,melds)||isStandardWin(hand,melds),sevenStarLan:isSevenStarLan(hand,melds),sevenPairs:isSevenPairs(hand,melds),standard:isStandardWin(hand,melds)};}
function tileLabel(t){if(t[0]==="m")return t[1]+"万";if(t[0]==="s")return t[1]+"条";if(t[0]==="p")return t[1]+"筒";return({E:"东",S:"南",W:"西",N:"北",C:"中",F:"发",P:"白"})[t]||t;}
function createRoom({roomId,hostId,mode="four",hostName="房主"}){
 assert(mode==="four"||mode==="two","只支持 four 或 two 模式");
 const size=mode==="four"?4:2,seats=Array.from({length:size},(_,i)=>({seat:i,kind:i===0?"human":"empty",playerId:i===0?hostId:null,name:i===0?hostName:"",score:0,connected:i===0}));
 return{roomId:String(roomId),mode,hostId,seats,status:"waiting",wall:[],hands:[],melds:Array.from({length:size},()=>[]),discards:Array.from({length:size},()=>[]),dealer:0,turn:0,createdAt:Date.now(),revision:0};
}
function removeHuman(room,playerId){const next=clone(room),seat=next.seats.find(s=>s.kind==="human"&&s.playerId===playerId);assert(seat,"找不到该真人玩家");seat.kind="empty";seat.playerId=null;seat.name="空位";seat.connected=false;next.revision++;return next;}
function hostReplaceWithAI(room,actorId,seatIndex,botName="AI陪打"){assert(actorId===room.hostId,"只有房主可以决定 AI 补位");const next=clone(room),seat=next.seats[seatIndex];assert(seat&&seat.kind==="empty","该座位不是空位");seat.kind="ai";seat.playerId=null;seat.name=botName;seat.connected=true;next.revision++;return next;}
function hostLeaveSeatEmpty(room,actorId,seatIndex){assert(actorId===room.hostId,"只有房主可以管理空位");const next=clone(room),seat=next.seats[seatIndex];assert(seat&&seat.kind==="empty","该座位不是空位");next.revision++;return next;}
function isHuman(seat){return !!seat&&seat.kind==="human"&&!!seat.playerId;}
/* Only transfers between two human seats are score-bearing.
 * AI winners and AI payers are always excluded. */
function calculateWinTransfers({seats,winnerSeat,payerSeat=null,amount=1,selfDraw=false}){
 assert(Number.isFinite(amount)&&amount>=0,"分数必须是非负数字");
 const winner=seats[winnerSeat];assert(winner,"胡牌座位不存在");
 if(!isHuman(winner))return[];
 const transfers=[];
 const add=(from,to,value)=>{if(from!==to&&isHuman(seats[from])&&isHuman(seats[to])&&value>0)transfers.push({from,to,amount:value});};
 if(selfDraw){seats.forEach((s,i)=>{if(i!==winnerSeat)add(i,winnerSeat,amount);});}
 else if(payerSeat!==null)add(payerSeat,winnerSeat,amount);
 return transfers;
}
function applyTransfers(seats,transfers){
 const next=clone(seats);for(const t of transfers){assert(Number.isInteger(t.from)&&Number.isInteger(t.to),"结算座位无效");assert(t.amount>=0&&Number.isFinite(t.amount),"结算金额无效");assert(isHuman(next[t.from])&&isHuman(next[t.to]),"禁止 AI 参与积分结算");next[t.from].score-=t.amount;next[t.to].score+=t.amount;}return next;
}
function createGame({roomId,hostId,mode="four",hostName="房主",rng=Math.random}){
 let room=createRoom({roomId,hostId,mode,hostName}),dealt=mode==="four"?dealFour(rng,0):dealTwo(rng,0);
 room.wall=dealt.wall;room.hands=dealt.hands;room.dealer=0;room.turn=0;room.status="playing";room.melds=room.seats.map(()=>[]);room.discards=room.seats.map(()=>[]);return room;
}

function canPong(hand,tile){return hand.filter(t=>t===tile).length>=2;}
function canKong(hand,tile){return hand.filter(t=>t===tile).length>=3;}
function chowOptions(hand,tile){
 if(!validTile(tile)||!SUITS.includes(tile[0]))return[];
 const suit=tile[0],rank=Number(tile[1]),options=[];
 for(const start of [rank-2,rank-1,rank]){if(start<1||start>7)continue;const seq=[suit+start,suit+(start+1),suit+(start+2)];if(!seq.includes(tile))continue;const need=seq.filter(t=>t!==tile);const copy=hand.slice(),used=[];let ok=true;for(const t of need){const i=copy.indexOf(t);if(i<0){ok=false;break;}copy.splice(i,1);used.push(t);}if(ok)options.push({tiles:seq,consume:used});}
 return options;
}
function availableClaims(hand,tile,{fromSeat,claimantSeat,melds=[]}={}){
 const result=[];if(canKong(hand,tile)){result.push({type:"kong"});return result;}
 if(canPong(hand,tile)){result.push({type:"pong"});return result;}
 if((fromSeat+1)%4===claimantSeat)for(const opt of chowOptions(hand,tile))result.push({type:"chow",...opt});
 return result;
}
function applyClaim(hand,melds,tile,claim,{fromSeat}={}){
 assert(["pong","kong","chow"].includes(claim.type),"不支持的副露类型");
 const nextHand=hand.slice(),used=claim.type==="chow"?claim.consume:Array(claim.type==="pong"?2:3).fill(tile);
 for(const t of used){const i=nextHand.indexOf(t);assert(i>=0,"手牌不足，无法执行副露");nextHand.splice(i,1);}
 const tiles=claim.type==="chow"?claim.tiles.slice():used.concat(tile);
 return{hand:sortHand(nextHand),melds:melds.concat([{type:claim.type,tiles,fromSeat,concealed:false}])};
}


function tileKeepValue(hand,tile){
 const same=hand.filter(t=>t===tile).length;
 let value=same*4;
 if(SUITS.includes(tile[0])){const r=Number(tile[1]),s=tile[0];for(const d of [-2,-1,1,2]){const n=r+d;if(n>=1&&n<=9&&hand.includes(s+n))value+=(Math.abs(d)===1?2.2:0.9);}}
 else value+=same?1:0;
 return value;
}
function chooseAIDiscard(hand){
 assert(hand.length>0,"AI没有可打出的手牌");
 let best=hand[0],score=Infinity;
 for(const t of hand){const rest=hand.slice(),i=rest.indexOf(t);rest.splice(i,1);const value=tileKeepValue(rest,t);const honors=HONORS.includes(t)?1.3:0;const edge=SUITS.includes(t[0])&&(t[1]==="1"||t[1]==="9")?0.35:0;const s=value+honors+edge;
 if(s<score){score=s;best=t;}}
 return best;
}
function chooseAIClaim(hand,melds,tile,{fromSeat,claimantSeat}={}){
 const win=checkWin(hand.concat(tile),melds);if(win.win)return{type:"win"};
 const opts=availableClaims(hand,tile,{fromSeat,claimantSeat,melds});
 const kong=opts.find(x=>x.type==="kong");if(kong)return kong;
 const pong=opts.find(x=>x.type==="pong");if(pong)return pong;
 const chow=opts.filter(x=>x.type==="chow");
 if(chow.length){let best=null,bestScore=-Infinity;for(const c of chow){const after=hand.slice();for(const t of c.consume)after.splice(after.indexOf(t),1);const score=after.reduce((v,t)=>v+tileKeepValue(after.filter(x=>x!==t),t),0);if(score>bestScore){bestScore=score;best=c;}}if(best&&bestScore>0)return best;}
 return null;
}

root.GouDanMahjong={SUITS,HONORS,ALL_TILES,createWall,shuffle,sortHand,countTiles,dealFour,dealTwo,isSevenStarLan,isSevenPairs,isStandardWin,checkWin,tileLabel,createRoom,createGame,removeHuman,hostReplaceWithAI,hostLeaveSeatEmpty,isHuman,calculateWinTransfers,applyTransfers,canPong,canKong,chowOptions,availableClaims,applyClaim,tileKeepValue,chooseAIDiscard,chooseAIClaim};
})(typeof window!=="undefined"?window:globalThis);
