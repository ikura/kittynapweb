(()=>{'use strict';
const KEY='kitty-nap-web.v2',BUILD_VERSION='14',names0=['You','Milo','Juniper','Pip','Clover'];
const SUITS=['clubs','diamonds','hearts','spades'],RANKS=[8,9,10,11,12,13,14];
const SUIT_GLYPH={clubs:'♣',diamonds:'♦',hearts:'♥',spades:'♠'},RANK_GLYPH={8:'8',9:'9',10:'10',11:'J',12:'Q',13:'K',14:'A'};
const SUIT_LABEL={clubs:'clubs',diamonds:'diamonds',hearts:'hearts',spades:'spades'};
const PRESETS={
 rock:{title:'The Rock',description:'Patient and cautious; waits for reliable hands.',values:[10,10,20,10,20]},
 shark:{title:'The Shark',description:'Selective, forceful and alert to rivals.',values:[20,85,60,70,60]},
 gambler:{title:'The Gambler',description:'Enjoys speculative hands without fighting every auction.',values:[80,20,50,20,70]},
 maniac:{title:'The Maniac',description:'Embraces risk and contests almost every opportunity.',values:[90,95,50,70,80]},
 opportunist:{title:'The Opportunist',description:'Watches the kitty and pays for useful information.',values:[35,50,95,30,80]},
 saboteur:{title:'The Saboteur',description:'Fights to keep rivals away from a valuable kitty.',values:[40,90,90,100,50]},
 economist:{title:'The Economist',description:'Pursues expected profit with a keen eye on the kitty.',values:[50,50,100,0,50]},
 balanced:{title:'Balanced',description:'An even mix of caution, competition and curiosity.',values:[50,50,50,50,50]}
};
const SLIDERS=[['looseness','Looseness','Tight','Loose'],['aggression','Aggression','Passive','Aggressive'],['kittySensitivity','Kitty sensitivity','Indifferent','Opportunistic'],['competitiveness','Competitiveness','Self-interested','Adversarial'],['curiosity','Information seeking','Frugal','Curious']];
const RED=['hearts','diamonds'];
const root=document.getElementById('app'),announcer=document.getElementById('announcer'),speechLayer=document.getElementById('speech-layer');
let store=readStore(),session=normalizeSession(store.session||null),handRecords=store.handRecords||[],configs=normalizeConfigs(store.configs||defaultConfigs()),screen='welcome',modal=null,expandedRecent=false,botRecordSeat=null,botTimer=null,runToken=0,transitioning=false,roundTimer=null,decisionWorker=null,decisionResolve=null,decisionSequence=0;
function defaultConfigs(){return Array.from({length:5},(_,i)=>({name:names0[i],skill:'advanced',basePreset:'balanced',personality:[...PRESETS.balanced.values]}))}
function readStore(){try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return{}}}
function normalizeConfigs(value){return Array.from({length:5},(_,i)=>{const c=value?.[i]||{},legacy=String(c.skill||c.difficulty||c.level||'').toLowerCase(),migration={friendly:['beginner','rock'],sharp:['advanced','balanced'],expert:['expert','balanced']},mapped=migration[legacy],skill=mapped?.[0]||(['beginner','intermediate','advanced','expert'].includes(legacy)?legacy:'advanced'),basePreset=c.basePreset||c.preset||mapped?.[1]||'balanced',preset=PRESETS[basePreset]||PRESETS.balanced;let personality=Array.isArray(c.personality)?c.personality.slice(0,5):[...preset.values];while(personality.length<5)personality.push(50);const normalized=personality.every(v=>Number(v)<=1);personality=personality.map(v=>Number.isFinite(Number(v))?Math.max(0,Math.min(100,normalized?Number(v)*100:Number(v))):50);return{name:c.name||names0[i],skill,basePreset:PRESETS[basePreset]?basePreset:'balanced',personality}})}
function normalizeEvidence(e={}){return{opportunities:Number(e.opportunities)||0,bids:Number(e.bids)||0,napBids:Number(e.napBids)||0,overbids:Number(e.overbids)||0,inspections:Number(e.inspections)||0,completedContracts:Number(e.completedContracts)||Number(e.contracts)||0,madeContracts:Number(e.madeContracts)||Number(e.made)||0}}
function normalizeSession(s){if(!s)return null;s.opponentEvidence=Array.from({length:5},(_,i)=>normalizeEvidence(s.opponentEvidence?.[i]));if(s.phase==='bidding'||s.phase==='discard')s.voidSuits=[];s.voidSuits=Array.from({length:5},(_,i)=>Array.isArray(s.voidSuits?.[i])?s.voidSuits[i]:[]);return s}
function save(){store.session=session;store.handRecords=handRecords;store.configs=configs;try{localStorage.setItem(KEY,JSON.stringify({session,handRecords,configs}))}catch{}}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function randomSeed(){if(globalThis.crypto?.getRandomValues){const value=new Uint32Array(1);globalThis.crypto.getRandomValues(value);return value[0]>>>0}return (Date.now()^Math.floor(performance.now()*1000003)^Math.floor(Math.random()*0xffffffff))>>>0}
function rng(){session.rng=(Math.imul(session.rng,1664525)+1013904223)>>>0;return session.rng/4294967296}
function newCard(suit,rank){return{id:`${suit}-${rank}`,suit,rank}}
function cardLabel(c){return `${RANK_GLYPH[c.rank]}${SUIT_GLYPH[c.suit]}`}
function cardName(c){return `${RANK_GLYPH[c.rank]} of ${SUIT_LABEL[c.suit]}`}
function sortHand(hand){
 const groups={};for(const s of SUITS)groups[s]=hand.filter(c=>c.suit===s).sort((a,b)=>b.rank-a.rank);
 const black=['clubs','spades'].filter(s=>groups[s].length),red=['hearts','diamonds'].filter(s=>groups[s].length);
 const startRed=red.length>black.length;let a=startRed?red:black,b=startRed?black:red,out=[];
 while(a.length||b.length){if(a.length)out.push(a.shift());if(b.length)out.push(b.shift())}
 return out.flatMap(s=>groups[s]);
}
function trackGameEvent(name, details={}){
 const layer=window.dataLayer;
 if(!Array.isArray(layer))return;
 layer.push({
  event:`kitty_nap_${name}`,
  game_build:BUILD_VERSION,
  hand_number:session?.handNumber,
  double_on:session?.doubleOn,
  ...details
 });
}
function freshGame(){
 const seed=randomSeed();session={phase:'bidding',handNumber:0,dealer:0,players:configs.map((c,i)=>({name:c.name||names0[i],bankroll:100,hand:[],tricks:0,hasLooked:false})),kitty:0,doubleOn:false,clearDoubleOnAtNextDeal:false,currentBid:null,leadingBidder:null,winningBid:null,winningPlayer:null,currentBidder:0,currentPlayer:0,currentTrick:[],played:Array.from({length:5},()=>[]),voidSuits:Array.from({length:5},()=>[]),winningCardIds:[],trickCounts:[0,0,0,0,0],completed:0,trump:null,bidHistory:[],originalHands:[],floater:null,originalFloater:null,revealedFloater:null,discarded:null,undealt:[],reveal:false,message:'The floater is moving left. Choose your risk carefully.',roundResult:'',gamePL:[0,0,0,0,0],plHistory:[{handNumber:0,values:[0,0,0,0,0]}],formerPlayers:[],botRecords:Array.from({length:5},()=>[]),opponentEvidence:Array.from({length:5},()=>({opportunities:0,bids:0,napBids:0,overbids:0,inspections:0,completedContracts:0,madeContracts:0})),diagnostics:[],seed,rng:seed};
 screen='game';trackGameEvent('game_started');deal();
}
function deckCards(){return SUITS.flatMap(s=>RANKS.map(r=>newCard(s,r)))}
function shuffle(deck){for(let i=deck.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}return deck}
function deal(){
 if(session.clearDoubleOnAtNextDeal){session.doubleOn=false;session.clearDoubleOnAtNextDeal=false}
 session.handNumber++;trackGameEvent('hand_started');session.phase='bidding';session.currentBid=null;session.leadingBidder=null;session.winningBid=null;session.winningPlayer=null;
 session.currentTrick=[];session.voidSuits=Array.from({length:5},()=>[]);session.played=Array.from({length:5},()=>[]);session.winningCardIds=[];session.completed=0;session.trump=null;
 session.bidHistory=[];session.revealedFloater=null;session.discarded=null;session.reveal=false;session.trickCounts=[0,0,0,0,0];session.players.forEach((p,i)=>{p.hand=[];p.tricks=0;p.hasLooked=i===session.dealer;p.bankroll=Math.max(0,p.bankroll-1);session.gamePL[i]--;session.kitty++});
 const deck=shuffle(deckCards());for(let n=0;n<5;n++)for(let i=0;i<5;i++)session.players[i].hand.push(deck.pop());
 session.originalHands=session.players.map(p=>p.hand.map(c=>({...c})));session.floater=deck.pop();session.originalFloater={...session.floater};session.undealt=deck;
 session.currentBidder=(session.dealer+1)%5;session.currentPlayer=session.currentBidder;session.message='Bidding moves left from the dealer.';session.roundResult='';
 save();render();animateTransfers(Array.from({length:5},(_,i)=>({from:i,to:null,amount:1})));pumpBots();
}
function newBid(kind,usesFloater=false){const defs={pass:[0,0,0],three:[10,1,3],four:[usesFloater?20:21,2,4],nap:[usesFloater?30:31,3,5],napoleon:[usesFloater?40:41,6,5]},d=defs[kind];return{kind,usesFloater,order:d[0],payment:d[1],tricks:d[2],title:kind==='pass'?'Pass':`${kind==='three'?'3':kind==='four'?'4':kind==='nap'?'Nap':'Napoleon'}${usesFloater?'-with':'-without'}`}}
function nativeBid(b){return{kind:b.kind,title:b.title,order:b.order,pay:b.payment,tricks:b.tricks,with:b.usesFloater}}
function legalBids(){return window.KittyNapRules.legalBids(session.currentBid?nativeBid(session.currentBid):null).map(x=>newBid(x.kind,x.with))}

function positionSpeechBubbles(){
 if(!speechLayer)return;
 speechLayer.querySelectorAll('.decision-bubble').forEach(bubble=>{
  const seat=root.querySelector(`.seat[data-seat="${bubble.dataset.player}"]`);
  if(!seat){bubble.remove();return}
  const rect=seat.getBoundingClientRect();
  const below=bubble.classList.contains('bubble-below');
  bubble.style.left=`${rect.left+window.scrollX+rect.width/2}px`;
  bubble.style.top=`${window.scrollY+(below?rect.bottom+5:rect.top-43)}px`;
 });
}
function showDecisionBubble(player,text){
 if(!speechLayer)return;
 speechLayer.querySelector(`[data-player="${player}"]`)?.remove();
 const bubble=document.createElement('span');
 bubble.className=player===2||player===3?'decision-bubble bubble-below':'decision-bubble';
 bubble.dataset.player=String(player);
 bubble.textContent=text;
 speechLayer.append(bubble);
 positionSpeechBubbles();
 setTimeout(()=>bubble.remove(),1650);
}
function inspectCost(){return session.doubleOn?2:1}
function inspect(player){if(!session||session.phase!=='bidding'||session.currentBidder!==player)return false;const p=session.players[player],cost=inspectCost();if(p.hasLooked||p.bankroll<cost||!session.floater)return false;p.bankroll-=cost;session.gamePL[player]-=cost;session.kitty+=cost;p.hasLooked=true;session.opponentEvidence[player].inspections++;if(player===0)trackGameEvent('floater_viewed',{look_cost:cost});session.message=player===0?`You paid ${cost}p to inspect the floater.`:`${p.name} pays ${cost}p to inspect the floater.`;save();return true}
function bidAnalytics(bid){
 return {bid_kind:bid.kind, bid_type:bid.title, uses_floater:bid.usesFloater};
}
function commitBid(player,bid){
 if(!session||session.phase!=='bidding'||session.currentBidder!==player)return;
 const options=legalBids();
 if(!options.some(option=>option.order===bid.order))return;
 for(const option of options){
  if(option.kind==='pass')continue;
  trackGameEvent('bid_opportunity',{
   ...bidAnalytics(option), bidder_type:player===0?'human':'bot',
   bid_selected:option.order===bid.order?'yes':'no'
  });
 }
 if(player===0)trackGameEvent(bid.kind==='pass'?'passed':'bid_placed',{
  ...bidAnalytics(bid), is_raise:!!session.currentBid&&bid.kind!=='pass'
 });
 showDecisionBubble(player,bid.kind==='pass'?'Pass':bid.title.replace(/-/g,' '));
 session.bidHistory.push({playerIndex:player,playerName:session.players[player].name,bid,lookedAtFloater:session.players[player].hasLooked});
 session.opponentEvidence[player].opportunities++;session.opponentEvidence[player].bids+=bid.kind==='pass'?0:1;if(bid.kind==='nap'||bid.kind==='napoleon')session.opponentEvidence[player].napBids++;if(bid.kind!=='pass'&&session.currentBid)session.opponentEvidence[player].overbids++;
 if(bid.kind!=='pass'){session.currentBid=bid;session.leadingBidder=player;session.message=player===0?`You bid ${bid.title}. The table is listening.`:`${session.players[player].name} bids ${bid.title}.`}
 else session.message=player===0?'You passed.':`${session.players[player].name} passed.`;
 if(player===session.dealer){finishAuction();return}
 session.currentBidder=(player+1)%5;save();render();pumpBots();
}
function finishAuction(){
 for(const {playerIndex,bid} of session.bidHistory){
  if(bid.kind==='pass')continue;
  trackGameEvent('bid_result',{
   ...bidAnalytics(bid), bidder_type:playerIndex===0?'human':'bot',
   auction_result:playerIndex===session.leadingBidder?'bid_won':'overbid'
  });
 }
 if(!session.currentBid){trackGameEvent('hand_completed',{outcome:'all_passed',player_outcome:'all_passed'});session.phase='summary';session.doubleOn=true;session.clearDoubleOnAtNextDeal=false;session.roundResult='No one bid. Double on for the next hand.';session.message=session.roundResult;save();render();return}
 session.winningBid=session.currentBid;session.winningPlayer=session.leadingBidder;session.currentPlayer=session.winningPlayer;session.trickCounts=[0,0,0,0,0];
 session.message=`${session.players[session.winningPlayer].name} won ${session.winningBid.title}.`;
 if(session.winningBid.usesFloater){session.phase='discard';session.message=session.winningPlayer===0?'Choose one card to discard for the floater.':`${session.players[session.winningPlayer].name} is choosing a discard.`;if(session.winningPlayer!==0){save();render();pumpBots();return}}
 else beginPlay();save();render();pumpBots();
}
function replaceCard(player,discard){if(!session||session.phase!=='discard'||session.winningPlayer!==player)return;const p=session.players[player],floater=session.floater;if(!floater||(!p.hand.some(c=>c.id===discard.id)&&floater.id!==discard.id))return;
 if(discard.id===floater.id){session.discarded={...floater};session.revealedFloater=null;session.floater=null}
 else{p.hand=p.hand.filter(c=>c.id!==discard.id);p.hand.push({...floater});session.discarded={...discard};session.revealedFloater={...floater}}
 session.phase='playing';session.message=player===0?'Floater exchanged. Lead with purpose.':`${p.name} accepts the floater.`;beginPlay();
}
function beginPlay(){session.phase='playing';session.currentTrick=[];session.currentPlayer=session.winningPlayer;session.trump=null;session.message='The first card sets trump.';save();render();pumpBots()}
function legalCards(player){return window.KittyNapRules.legalCards(session.players[player].hand,session.currentTrick.map(x=>({i:x.playerIndex,card:x.card})),session.winningBid?{kind:session.winningBid.kind}:null,session.completed)}
function trickWinner(){return window.KittyNapRules.winner(session.currentTrick.map(x=>({i:x.playerIndex,card:x.card})),session.trump)}
function cardBeats(a,b,lead){if(a.suit===session.trump&&b.suit!==session.trump)return true;if(a.suit!==session.trump&&b.suit===session.trump)return false;if(a.suit===b.suit)return a.rank>b.rank;return a.suit===lead&&b.suit!==lead}
function playCard(player,card){
 if(!session||session.phase!=='playing'||session.currentPlayer!==player)return false;const p=session.players[player],legal=legalCards(player);if(!legal.some(c=>c.id===card.id))return false;
 if(session.currentTrick.length&&card.suit!==session.currentTrick[0].card.suit){session.voidSuits ||= Array.from({length:5},()=>[]);if(!session.voidSuits[player].includes(session.currentTrick[0].card.suit))session.voidSuits[player].push(session.currentTrick[0].card.suit)}
 p.hand=p.hand.filter(c=>c.id!==card.id);session.played[player].push({...card});
 if(!session.currentTrick.length){if(!session.trump)session.trump=card.suit;session.message=`${p.name} leads ${cardLabel(card)}. Trump is ${SUIT_GLYPH[session.trump]}.`}
 session.currentTrick.push({playerIndex:player,card:{...card}});
 if(session.currentTrick.length<5){session.currentPlayer=(player+1)%5;save();render();return true}
 const winner=trickWinner(),winCard=session.currentTrick.find(x=>x.playerIndex===winner).card;session.winningCardIds.push(winCard.id);session.trickCounts[winner]++;session.players.forEach((playerState,i)=>playerState.tricks=session.trickCounts[i]);session.completed++;
 session.message=`${session.players[winner].name} wins the trick.`;session.currentTrick=[];
 const bidderTricks=session.trickCounts[session.winningPlayer],losses=session.completed-bidderTricks,allowedLosses=5-session.winningBid.tricks;
 if(bidderTricks>=session.winningBid.tricks||losses>allowedLosses||session.completed===5){finishRound();return true}
 session.currentPlayer=winner;save();render();return true;
}
function effectivePayment(bid){return bid.payment*(session.doubleOn?2:1)}
function settle(){
 const bid=session.winningBid,winner=session.winningPlayer,made=session.trickCounts[winner]>=bid.tricks,before=session.players.map(p=>p.bankroll),kittyBefore=session.kitty;
 const scored=window.KittyNapRules.settle({kind:bid.kind,pay:bid.payment},winner,made,before,session.kitty,session.doubleOn);
 scored.deltas.forEach((d,i)=>{session.players[i].bankroll+=d;session.gamePL[i]+=d});session.kitty+=scored.kittyDelta;
 const delta=scored.deltas[0],base=bid.payment*(session.doubleOn?1:1)*(made?(winner===0?4:-1):(winner===0?-4:0));
 const rec={date:new Date().toISOString(),handNumber:session.handNumber,bidTitle:bid.title,bidKind:bid.kind,usesFloater:bid.usesFloater,bidderIndex:winner,bidderName:session.players[winner].name,bidderSkill:winner?configs[winner].skill:null,made,humanWon:made&&winner===0,estimatedChance:winner===0?estimateChance(0,bid):0,bankrollDelta:delta,baselineDelta:base};
 handRecords.unshift(rec);handRecords=handRecords.slice(0,500);
 session.opponentEvidence[winner].completedContracts++;if(made)session.opponentEvidence[winner].madeContracts++;
 if(winner!==0)session.botRecords[winner].unshift({bidTitle:bid.title,kind:bid.kind,usesFloater:bid.usesFloater,made,bankrollDelta:session.players[winner].bankroll-before[winner],date:rec.date});
 session.clearDoubleOnAtNextDeal=made;session.roundResult=made?`${session.players[winner].name} made ${bid.title} with ${session.trickCounts[winner]} tricks.`:`${session.players[winner].name} missed ${bid.title} with ${session.trickCounts[winner]} tricks.`;
 session.message=session.roundResult;session.phase='summary';session.plHistory.push({handNumber:session.handNumber,values:[...session.gamePL]});
 trackGameEvent('hand_completed',{
  outcome:made?'contract_made':'contract_missed',
  player_outcome:winner===0
   ? (made?'bid_won_contract_won':'bid_won_contract_lost')
   : (made?'defense_failed':'defended'),
  ...bidAnalytics(bid), bidder_type:winner===0?'human':'bot',
  tricks_won:session.trickCounts[winner]
 });
 save();render();animateSettlement(winner,made,bid,before,kittyBefore);
}
function estimateChance(i,bid){const hand=session.originalHands[i]||session.players[i].hand;let high=hand.filter(c=>c.rank>=11).length,suits={};hand.forEach(c=>suits[c.suit]=(suits[c.suit]||0)+1);let max=Math.max(0,...Object.values(suits)),base=.28+high*.08+Math.max(0,max-2)*.07- Math.max(0,bid.tricks-3)*.11;return Math.max(.08,Math.min(.94,base+(bid.usesFloater&&session.players[i].hasLooked?.08:0)))}
function finishRound(){settle()}
function threshold(){return session.doubleOn&&!session.clearDoubleOnAtNextDeal?13:7}
function needsFunds(){return session.players.some(p=>p.bankroll<threshold())}
function canAdvance(){return !needsFunds()&&session.phase==='summary'}
function nextHand(){if(!canAdvance()||transitioning)return;cancelBots();transitioning=true;render();roundTimer=setTimeout(()=>{if(!session)return;session.dealer=(session.dealer+1)%5;transitioning=false;roundTimer=null;deal()},1500)}
function exitToTitle(){cancelBots();screen='welcome';modal=null;save();render()}
function newGameToTitle(){cancelBots();session=null;screen='welcome';modal=null;save();render()}
function replenish(){if(!session)return;for(let p of session.players)if(p.bankroll<threshold())p.bankroll=100;save();render()}
const replacementNames=['Avery','Bailey','Casey','Devon','Ellis','Frankie','Harper','Jamie','Morgan','Riley','Sasha','Taylor'];
function replaceUnderfunded(){if(!session||session.players[0].bankroll<threshold())return;const i=session.players.findIndex((p,n)=>n>0&&p.bankroll<threshold());if(i<1)return;const old=session.players[i];session.formerPlayers.push({name:old.name,skill:configs[i].skill,profitLoss:session.gamePL[i]});const used=new Set(session.players.map(p=>p.name));const name=replacementNames.find(n=>!used.has(n))||`Bot ${session.handNumber}`,legacy=[['beginner','rock'],['advanced','balanced'],['expert','balanced']][Math.floor(rng()*3)];session.players[i]={name,bankroll:100,hand:[],tricks:0,hasLooked:false};configs[i]={name,skill:legacy[0],basePreset:legacy[1],personality:[...PRESETS[legacy[1]].values]};session.gamePL[i]=0;session.plHistory.forEach(p=>p.values[i]=0);session.botRecords[i]=[];session.opponentEvidence[i]={opportunities:0,bids:0,napBids:0,overbids:0,inspections:0,completedContracts:0,madeContracts:0};save();render()}
function botContext(i){
 const p=session.players[i],seed=BigInt.asUintN(64,(BigInt(session.seed??0)<<32n)+BigInt(session.handNumber)*1000003n+BigInt(i*101+session.completed*7+session.currentTrick.length)).toString();
 return{playerIndex:i,hand:p.hand.map(c=>({...c})),handCounts:session.players.map(x=>x.hand.length),playedCardsByPlayer:session.played.map(cards=>cards.map(c=>({...c}))),currentTrick:session.currentTrick.map(x=>({playerIndex:x.playerIndex,card:{...x.card}})),trickCounts:session.trickCounts.slice(),completedTricks:session.completed,trump:session.trump,winningBid:session.winningBid?{...session.winningBid}:null,winningPlayerIndex:session.winningPlayer,currentPlayerIndex:session.currentPlayer,currentBid:session.currentBid?{...session.currentBid}:null,leadingBidderIndex:session.leadingBidder,kitty:session.kitty,doubleOn:session.doubleOn,bankrolls:session.players.map(x=>x.bankroll),voidSuits:session.voidSuits.map(v=>v.slice()),knownDeadCard:i===session.winningPlayer&&session.winningBid?.usesFloater?session.discarded:null,knownFloater:p.hasLooked?session.originalFloater:null,opponentEvidence:session.opponentEvidence.map(e=>({...e})),originalHand:(session.originalHands[i]||p.hand).map(c=>({...c})),bidHistory:session.bidHistory.map(e=>({playerIndex:e.playerIndex,playerName:e.playerName,bid:{...e.bid},lookedAtFloater:e.lookedAtFloater})),configuration:{...configs[i],personality:configs[i].personality.map(value=>value/100)},seed};
}
function cancelDecision(){if(decisionWorker){decisionWorker.terminate();decisionWorker=null}if(decisionResolve){const resolve=decisionResolve;decisionResolve=null;resolve(null)}}
function requestBotDecision(i,stage,payload,token){const ctx=botContext(i),fallback=()=>window.KittyNapBot.decision(ctx,stage,payload);if(typeof Worker==='undefined')return Promise.resolve(fallback());return new Promise(resolve=>{const id=++decisionSequence;let worker;try{worker=new Worker(new URL('./bot-worker.js',document.baseURI))}catch{return resolve(fallback())}decisionWorker=worker;decisionResolve=resolve;const finish=value=>{if(decisionWorker===worker)decisionWorker=null;if(decisionResolve===resolve)decisionResolve=null;worker.terminate();if(token!==runToken)return resolve(null);resolve(value)};worker.onmessage=e=>{if(e.data?.id===id)finish(e.data.error?fallback():e.data.result)};worker.onerror=()=>finish(fallback());worker.postMessage({id,ctx,stage,payload})})}
function recordBotDiagnostic(d){if(!session?.captureDiagnostics||!d)return;session.diagnostics.unshift(d);session.diagnostics=session.diagnostics.slice(0,200);save()}
function cancelBots(){runToken++;if(botTimer)clearTimeout(botTimer);botTimer=null;cancelDecision();if(roundTimer){clearTimeout(roundTimer);roundTimer=null;transitioning=false}}
function pumpBots(){cancelBots();const token=runToken;const step=()=>{if(token!==runToken||screen!=='game'||modal)return;let actor=-1,action='';if(session?.phase==='bidding'&&session.currentBidder!==0){actor=session.currentBidder;action='bid'}else if(session?.phase==='discard'&&session.winningPlayer!==0){actor=session.winningPlayer;action='discard'}else if(session?.phase==='playing'&&session.currentPlayer!==0){actor=session.currentPlayer;action='play'}else return;botTimer=setTimeout(async()=>{botTimer=null;if(token!==runToken||!session)return;try{await botAction(actor,action,token)}catch(error){console.error('Bot decision failed',error);if(token!==runToken)return;if(action==='bid')commitBid(actor,newBid('pass'));else if(action==='discard')replaceCard(actor,session.floater);else if(action==='play')playCard(actor,legalCards(actor)[0])}if(token===runToken)step()},300)};step()}
async function botAction(i,action,token=runToken){const hand=session.players[i].hand,cfg=configs[i];let picked;
 if(action==='bid'){
  const cost=session.players[i].hasLooked?null:inspectCost(),analysis=await requestBotDecision(i,'auction',{legalBids:legalBids(),inspectionCost:cost},token);if(!analysis||token!==runToken)return;
  recordBotDiagnostic(analysis.inspection?.diagnostic);
  if(analysis.inspection?.value&&inspect(i)){save();render();const informed=await requestBotDecision(i,'bid',{legalBids:legalBids()},token);if(!informed||token!==runToken)return;recordBotDiagnostic(informed.diagnostic);picked=informed.value}
  else{recordBotDiagnostic(analysis.bid?.diagnostic);picked=analysis.bid?.value}
  commitBid(i,picked||newBid('pass'));
 }else if(action==='discard'){
  const result=await requestBotDecision(i,'exchange',{floater:{...session.floater}},token);if(!result||token!==runToken)return;recordBotDiagnostic(result.diagnostic);picked=result.value||hand[0];replaceCard(i,picked);save();render();
 }else if(action==='play'){
  const result=await requestBotDecision(i,'play',{legalCards:legalCards(i)},token);if(!result||token!==runToken)return;recordBotDiagnostic(result.diagnostic);picked=result.value||legalCards(i)[0];playCard(i,picked);
 }
}
function handStrength(hand){let strength=hand.reduce((v,c)=>v+({14:2.25,13:1.5,12:.8,11:.35}[c.rank]||0),0),counts={};hand.forEach(c=>counts[c.suit]=(counts[c.suit]||0)+1);const longest=Math.max(0,...Object.values(counts));return strength+longest*.65}
function chooseBotBid(i){const p=session.players[i],hand=p.hasLooked&&session.floater?postExchangeHand(p.hand,session.floater):p.hand;return chooseBotBidForHand(hand,session.currentBid,configs[i],session.kitty)}
function postExchangeHand(hand,floater){const discard=chooseDiscard(hand,floater);return hand.filter(c=>c.id!==discard.id).concat(floater)}
function chooseBotBidForHand(hand,current,cfg,kitty){const legal=window.KittyNapRules.legalBids(current?nativeBid(current):null).map(x=>newBid(x.kind,x.with)).filter(b=>b.kind!=='pass'),score=handStrength(hand),loose=cfg.personality[0]/100,aggr=cfg.personality[1]/100,skillOffset={beginner:.55,intermediate:.25,advanced:0,expert:-.15}[cfg.skill]||0,thresholds={three:3.8-loose*.7,four:5.7-loose*.8,nap:8.5-loose*.9,napoleon:10.5-loose};let pick=newBid('pass');for(const b of legal){let need=thresholds[b.kind]+skillOffset;if(b.kind==='nap'||b.kind==='napoleon')need-=Math.min(1,kitty/100)*cfg.personality[2]/120;if(current&&cfg.personality[3]>50)need-=aggr*.35;if(score>=need)pick=b}return pick}
function chooseDiscard(hand,floater){let choice=hand[0],best=-Infinity;for(const c of hand){let after=hand.filter(x=>x.id!==c.id).concat(floater),score=handStrength(after);if(score>best){best=score;choice=c}}return choice}
function chooseBotPlay(i,legal){const mistake={beginner:.18,intermediate:.09,advanced:.03,expert:0}[configs[i].skill]||0;if(rng()<mistake)return legal[Math.floor(rng()*legal.length)];const need=session.winningBid.tricks-session.trickCounts[i],isBidder=i===session.winningPlayer,wins=legal.filter(c=>{const trial=[...session.currentTrick,{playerIndex:i,card:c}],best=window.KittyNapRules.winner(trial.map(x=>({i:x.playerIndex,card:x.card})),session.trump);return best===i});const currentWinner=session.currentTrick.length?trickWinner():-1;
 if(isBidder&&need>0&&wins.length)return wins.sort((a,b)=>a.rank-b.rank)[0];if(!isBidder&&currentWinner!==session.winningPlayer&&wins.length)return wins.sort((a,b)=>a.rank-b.rank)[0];return [...legal].sort((a,b)=>a.rank-b.rank)[0]}
function recordDecision(i,stage,selected){if(!session.captureDiagnostics)return;const estimate=Math.max(.02,Math.min(.98,(handStrength(session.players[i].hand)-2)/9)),payment=session.currentBid?.payment||1,utility=estimate*(session.kitty+payment*4)-(1-estimate)*payment*4;session.diagnostics.unshift({schemaVersion:1,handNumber:session.handNumber,playerIndex:i,playerName:session.players[i].name,stage,selected,completionProbability:estimate,utility,skill:configs[i].skill,preset:configs[i].basePreset,kitty:session.kitty,seed:session.rng});session.diagnostics=session.diagnostics.slice(0,200);save()}

function renderCard(c,{small=false,disabled=false,current=false,won=false,muted=false,annotation=''}={}){
 const red=RED.includes(c.suit),trump=c.suit===session?.trump;
 const face=`<span class="rank">${RANK_GLYPH[c.rank]}</span><span class="suit">${SUIT_GLYPH[c.suit]}</span><span class="corner-suit">${SUIT_GLYPH[c.suit]}</span>`;if(small)return `<span class="card-wrap small-wrap"><span class="playing-card ${red?'red':''} ${trump?'trump-card':''} ${current?'current-card':''} ${won?'trick-winner':''} ${muted?'muted-card':''}" role="img" aria-label="${esc(cardName(c))}">${face}</span>${annotation?`<span class="card-tag">${esc(annotation)}</span>`:''}</span>`;return `<span class="card-wrap"><button class="playing-card ${red?'red':''} ${trump?'trump-card':''} ${disabled?'disabled':''}" data-card="${esc(c.id)}" aria-label="${esc(cardName(c))}" ${disabled?'disabled':''}>${face}</button>${annotation?`<span class="card-tag">${esc(annotation)}</span>`:''}</span>`
}
function sortedHumanHand(){return sortHand(session.players[0].hand)}
function bidShort(b){return b?.title||'—'}
function phaseHeadline(){return session.phase==='bidding'?'Make your move':session.phase==='playing'?'Find your rhythm':'At the table'}
function phaseLabel(){if(session.phase==='bidding')return session.currentBidder===0?'YOUR BID':'WAITING';if(session.phase==='discard')return session.winningPlayer===0?'YOUR TURN':'WAITING';if(session.phase==='playing')return session.currentPlayer===0?'YOUR TURN':'WAITING';return 'HAND COMPLETE'}
function escapedAttrs(c){return esc(c)}
function header(){const p=session.players[0];return `<header class="game-header"><div><div class="eyebrow">HAND ${session.handNumber}</div><h1>KITTY <span>NAP</span></h1><div class="phase-headline">${phaseHeadline()}</div></div><div class="header-tools"><div class="bankroll"><span>YOUR BANK</span><b>${p.bankroll}p</b></div><button class="icon-button" data-action="stats" aria-label="View stats">▥</button><button class="icon-button" data-action="settings" aria-label="Settings">⚙</button></div></header>`}
function fundsPrompt(){if(!needsFunds())return'';const humanLow=session.players[0].bankroll<threshold();return `<section class="funds-alert" role="alert"><div class="funds-icon">!</div><div class="funds-copy"><h2>A player needs more funds</h2><p>The next hand requires at least ${threshold()}p. Replenish low balances, or replace an underfunded opponent.</p></div><div class="funds-actions"><button data-action="replenish">Replenish funds</button>${!humanLow?'<button class="secondary" data-action="replace">Switch player</button>':''}<button class="text-action" data-action="new-title">Start new game</button><button class="text-action" data-action="exit-title">Exit game</button></div></section>`}
function seatCardRows(i){const played=session.played[i]||[],currentIDs=new Set(session.currentTrick.map(x=>x.card.id));let cards=played.map(c=>({c,wasPlayed:true}));if(session.reveal)cards=cards.concat(session.players[i].hand.map(c=>({c,wasPlayed:false})));return `<div class="seat-cards">${cards.map(({c,wasPlayed})=>renderCard(c,{small:true,current:currentIDs.has(c.id),won:wasPlayed&&session.winningCardIds.includes(c.id),muted:!wasPlayed,annotation:session.reveal?(c.id===session.originalFloater?.id?'FLOATER':c.id===session.discarded?.id?'DISCARD':''):''})).join('')}</div>`}
function seat(i){const p=session.players[i],active=(session.phase==='bidding'&&session.currentBidder===i)||(session.phase==='discard'&&session.winningPlayer===i)||(session.phase==='playing'&&session.currentPlayer===i),bidder=session.leadingBidder===i&&session.phase!=='bidding'?true:session.phase==='bidding'&&session.leadingBidder===i,cls=['seat',`seat-${i}`,i===0?'you':'bot',active?'active':'',bidder?'bid-leader':''].filter(Boolean).join(' '),last=[...session.bidHistory].reverse().find(e=>e.playerIndex===i);return `<div class="${cls}" data-seat="${i}" role="button" tabindex="0" aria-label="${esc(i===0?'Your seat':`View ${p.name}'s bid breakdown`)}"><span class="seat-top">${i===session.dealer?'<span class="dealer-crown" aria-label="Dealer · deck of cards"><span class="dealer-deck" aria-hidden="true"><i></i><i></i><i></i></span><b>D</b></span>':''}<strong>${esc(p.name)}</strong></span><span class="seat-cash">${p.bankroll}p</span><span class="seat-status">${last?esc(bidShort(last.bid)):session.winningPlayer===i?esc(session.winningBid?.title):''}${p.hasLooked?'<span class="eye-mark" aria-label="Looked at floater">👀</span>':''}</span>${seatCardRows(i)}</div>`}
function sleepers(){if(!session.reveal)return'';const first=session.discarded||session.originalFloater,tag=session.discarded?.id===session.originalFloater?.id?'FLOATER · DISCARD':session.discarded?'DISCARD':'FLOATER',cards=[first,...session.undealt];return `<div class="sleepers"><div class="section-kicker">SLEEPERS</div><div class="sleeper-row">${cards.map((c,i)=>renderCard(c,{small:true,annotation:i===0?tag:''})).join('')}</div></div>`}
function table(){const expanded=session.reveal;return `<section class="table-wrap ${expanded?'revealed-table':''}" aria-label="Five-player table"><div class="table-topline"><span>FIVE-PLAYER TABLE</span></div><div class="felt-table"><div class="table-seats">${session.players.map((_,i)=>seat(i)).join('')}</div><div class="table-center"><div class="pot-chip" role="img" aria-label="Kitty chips"><span class="chip-stack-icon"><i></i><i></i><i></i></span></div><div class="pot-label"><b>${session.kitty}p</b><span>kitty</span>${session.doubleOn?'<b class="double-badge">DOUBLE-ON</b>':''}</div>${session.trump?`<div class="trump-indicator"><span>TRUMP</span><b class="${RED.includes(session.trump)?'red':''}">${SUIT_GLYPH[session.trump]}</b></div>`:''}${sleepers()}</div></div></section>`}
function auctionHistory(){return `<section class="history-panel"><h3>PREVIOUS BIDS</h3>${session.bidHistory.length?`<ol>${session.bidHistory.map(e=>`<li><span>${esc(e.playerName)}</span><b class="${e.bid.kind==='pass'?'pass-bid':'auction-bid'}">${esc(e.bid.kind==='pass'?'Passed':e.bid.title)}</b><span class="look-note ${e.lookedAtFloater?'inspected':''}">${e.lookedAtFloater?'◉ Looked at floater':'Did not look'}</span></li>`).join('')}</ol>`:'<p>No bids yet. You are first to act.</p>'}</section>`}
function humanHand(){if(!['bidding','discard','playing'].includes(session.phase))return'';const sorted=sortedHumanHand(),waiting=phaseLabel()==='WAITING',legal=session.phase==='playing'&&session.currentPlayer===0?new Set(legalCards(0).map(c=>c.id)):null,peek=session.players[0].hasLooked&&session.phase==='bidding'&&session.floater,floater=(session.phase==='discard'&&session.winningPlayer===0)?session.floater:peek;
 const auctionActions=session.phase==='bidding'&&session.currentBidder===0?`<div class="hand-actions">${!session.players[0].hasLooked?`<button class="secondary inspect-button" data-action="inspect" ${session.players[0].bankroll<inspectCost()?'disabled':''}>◉ &nbsp;Look · ${inspectCost()}p</button>${session.players[0].bankroll<inspectCost()?`<span class="inspect-error">You need ${inspectCost()}p to inspect the floater.</span>`:''}`:''}<button class="secondary pass-button" data-bid="pass">Pass</button></div>`:'';
 return `<section class="hand-panel"><div class="hand-head"><div><div class="hand-state ${waiting?'waiting':''}">${phaseLabel()}</div><div class="hand-caption">YOUR HAND</div></div>${floater?`<div class="known-floater"><span class="section-kicker">${session.phase==='discard'?'THE FLOATER':'FLOATER'}</span>${renderCard(floater,{small:true,annotation:'FLOATER'})}${session.phase==='discard'?'<button class="discard-floater" data-action="discard-floater">Discard the floater</button>':''}</div>`:''}</div><div class="hand-cards">${sorted.map(c=>renderCard(c,{disabled:session.phase==='bidding'||waiting||(session.phase==='playing'&&!legal?.has(c.id))})).join('')}</div>${auctionActions}</section>`
}
function bidControls(){
 const yourTurn=session.currentBidder===0;
 const legalOrders=new Set(legalBids().map(b=>b.order));
 const showNapoleon=['nap','napoleon'].includes(session.currentBid?.kind);
 const bids=window.KittyNapRules.bidDefs.filter(b=>b.kind!=='napoleon'||showNapoleon);
 const waiting=yourTurn?'':`<div class="waiting-box"><span class="spinner"></span><span>${esc(session.players[session.currentBidder].name)} is considering the auction…</span></div>`;
 return `${waiting}<div class="bid-grid">${bids.map(def=>{
  const bid=newBid(def.kind,def.with);
  const blocked=!legalOrders.has(bid.order);
  return `<div class="bid-option ${bid.kind==='three'?'bid-full-row':''}"><button class="${blocked?'bid-outbid':''}" data-bid="${bid.kind}:${bid.usesFloater?'with':'without'}" ${blocked||!yourTurn?'disabled':''}><span>${esc(bid.title)}</span><b>${effectivePayment(bid)}p payment</b></button></div>`;
 }).join('')}</div>`;
}
function phasePanel(){
 let body='';if(session.phase==='bidding')body=`<section class="phase-panel"><div class="panel-heading"><div><div class="section-kicker">THE AUCTION</div>${session.currentBid?`<h2>Current bid · ${esc(session.currentBid.title)}</h2>`:''}</div><span class="turn-pill">${session.currentBidder===0?'YOUR BID':'WAITING'}</span></div>${session.currentBidder===0?'<p class="panel-copy">Inspect the floater, pass, or choose a legal raise.</p>':'<p class="panel-copy">The table is considering the next bid.</p>'}${bidControls()}</section>${auctionHistory()}`;
 else if(session.phase==='discard')body=`<section class="phase-panel"><div class="panel-heading"><div><div class="section-kicker">THE EXCHANGE</div><h2>${session.winningPlayer===0?'Trade one card for the floater':`${esc(session.players[session.winningPlayer].name)} is choosing`}</h2></div><span class="turn-pill">${session.winningPlayer===0?'YOUR TURN':'WAITING'}</span></div><p class="panel-copy">${session.winningPlayer===0?'Tap a card in your hand to discard it and take the floater. You can also discard the floater itself.':'The bidder is choosing a discard.'}</p></section>`;
 else if(session.phase==='playing')body=`<section class="phase-panel"><div class="panel-heading"><div><div class="section-kicker">${session.completed<5?`TRICK ${session.completed+1} OF 5`:'PLAY'}</div><h2>${session.currentPlayer===0?'Your turn to play':`${esc(session.players[session.currentPlayer].name)} to play`}</h2></div><span class="turn-pill">${phaseLabel()}</span></div><p class="panel-copy">${session.trump?`Trump is ${SUIT_GLYPH[session.trump]}. Follow suit when you can.`:'The first card played sets trump.'}</p></section>`;
 else body=summaryPanel();
 return `<div class="below-table">${body}</div>`;
}
function summaryPanel(){const noBid=!session.winningBid;return `<section class="phase-panel summary-panel"><div class="summary-result"><span class="flag-icon">${noBid?'↻':'⚑'}</span><div><div class="section-kicker">${noBid?'REDEAL':'HAND RESULT'}</div><h2>${esc(session.roundResult)}</h2><p>${noBid?'The kitty carries forward and the next hand is double-on.':`${esc(session.players[session.winningPlayer].name)} ${session.trickCounts[session.winningPlayer]} of ${session.winningBid.tricks} tricks required.`}</p></div></div><div class="summary-actions"><button class="secondary" data-action="reveal" ${session.reveal?'disabled':''}>${session.reveal?'Remaining cards are shown on the table.':'Reveal remaining cards'}</button><button class="primary" data-action="next-hand" ${!canAdvance()||transitioning?'disabled':''}>${transitioning?'Dealing…':needsFunds()?'Funds required':'Deal next hand'}</button></div></section>`}
function welcome(){const hasSaved=!!store.session;return `<div class="welcome-page"><header class="welcome-header"><div class="brand-mark">♣</div><div class="eyebrow">A LITTLE LUCK. A LOT OF NERVE.</div><h1>KITTY <span>NAP</span></h1><p class="tagline">Five players. One floater. The table is yours.</p></header><section class="welcome-card"><div class="club-art">♣</div><div class="section-kicker">A GAME OF NERVE</div><h2>Bid boldly. Play your hand.</h2><p>Five players. A handful of cards. One chance to turn the kitty into yours. Read the table, decide what the floater is worth, and try to make your contract.</p><div class="starting-stake"><span>STARTING STAKE</span><b>100p</b><small>Each player begins with 100 pennies.</small></div></section><div class="welcome-actions">${hasSaved?'<button class="primary full" data-action="continue">Continue saved game</button>':''}<button class="primary full" data-action="start-game">${hasSaved?'Start new game':'Deal the first hand'}</button><button class="secondary full" data-action="stats">Your table record</button><button class="secondary full" data-action="settings">Configure opponents</button></div><p class="welcome-foot">A LOCAL GAME AGAINST FOUR OPPONENTS</p></div>`}
function render(){if(!root)return;root.innerHTML=screen==='welcome'?`${welcome()}${modal?renderModal():''}`:`${header()}${fundsPrompt()}${table()}${humanHand()}${phasePanel()}<footer class="app-footer">Kitty Nap [${BUILD_VERSION}] - A little luck. A lot of nerve.</footer>${modal?renderModal():''}`;positionSpeechBubbles();document.body.classList.toggle('modal-open',!!modal);if(modal)root.querySelector('.modal-backdrop')?.focus({preventScroll:true});}

function renderModal(){if(modal==='settings')return settingsModal();if(modal==='stats')return statsModal();if(modal==='bot-record')return botModal();return''}
function settingsModal(){
 const diagnosticUI=session?`<section class="diagnostics-setting"><label class="check-row"><input type="checkbox" data-setting="diagnostics" ${session.captureDiagnostics?'checked':''}><span><b>Capture bot decision diagnostics</b><small>Store up to 200 sampled decisions with candidate utilities and observations.</small></span></label>${session.diagnostics.length?'<button class="secondary" data-action="export-diagnostics">Export bot diagnostics · JSON</button>':''}</section><div class="settings-session"><button class="secondary" data-action="start-new-title">Start new game</button><button class="secondary" data-action="exit-title">Exit to title</button></div>`:'';
 return `<div class="modal-backdrop" role="presentation"><section class="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-header"><div><div class="section-kicker">THE TABLE</div><h2 id="modal-title">Settings</h2></div><button class="done-button" data-action="close-modal">Done</button></header><div class="modal-content">${configs.slice(1).map((c,j)=>{const i=j+1,preset=PRESETS[c.basePreset]||PRESETS.balanced,isCustom=c.personality.some((v,n)=>v!==preset.values[n]);return `<section class="opponent-editor"><div class="editor-title"><div><span class="seat-number">${i+1}</span><h3>${esc(c.name)}</h3></div><span class="config-status">${isCustom?'Custom · based on ':''}${esc(preset.title)}</span></div><label class="field-label">Name<input data-setting="name" data-seat="${i}" value="${esc(c.name)}" maxlength="24" autocomplete="off"></label><div class="setting-row"><label>Personality preset<select data-setting="preset" data-seat="${i}">${Object.entries(PRESETS).map(([key,p])=>`<option value="${key}" ${key===c.basePreset?'selected':''}>${esc(p.title)}</option>`).join('')}</select></label><label>Skill<select data-setting="skill" data-seat="${i}">${['beginner','intermediate','advanced','expert'].map(x=>`<option value="${x}" ${x===c.skill?'selected':''}>${x[0].toUpperCase()+x.slice(1)}</option>`).join('')}</select></label></div><p class="preset-description">${esc(preset.description)}</p><details class="advanced-personality"><summary>Advanced personality</summary><div class="slider-list">${SLIDERS.map(([key,title,low,high],n)=>`<label class="slider-control"><span class="slider-heading"><b>${esc(title)}</b><output>${c.personality[n]}%</output></span><input type="range" min="0" max="100" step="1" value="${c.personality[n]}" data-setting="slider" data-seat="${i}" data-index="${n}" aria-label="${esc(title)}"><span class="slider-endpoints"><span>${esc(low)}</span><span>${esc(high)}</span></span></label>`).join('')}</div></details><button class="text-action reset-preset" data-action="reset-preset" data-seat="${i}">Reset to ${esc(preset.title)}</button></section>`}).join('')}${diagnosticUI}</div></section></div>`
}
function signed(v){return `${v>0?'+':''}${v}p`}
function pct(a,b){return b?Math.round(a/b*100):0}
function recentRow(r){const isHuman=r.bidderIndex===0,outcome=isHuman?(r.made?'Won':'Lost'):(r.made?'Defense Failed':'Defeated Successfully'),delta=!isHuman&&!r.made?'--':r.bankrollDelta;return `<article class="record-row"><time>${new Date(r.date).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time><div><b>${esc(r.bidTitle)}</b><small>${isHuman?'You':`${esc(r.bidderName)} · ${esc(r.bidderSkill||'advanced')}`}</small></div><span class="outcome ${r.made?'good':'bad'}">${outcome}</span><strong>${delta==='--'?'--':signed(delta)}</strong></article>`}
function contractGroups(records,bySeat=null){const kinds=['three','four','nap','napoleon'];return kinds.map(kind=>{const rows=records.filter(r=>r.bidKind===kind&&(bySeat===null||r.bidderIndex===bySeat));return{kind,rows,wins:rows.filter(r=>r.made).length,pl:rows.reduce((n,r)=>n+(bySeat===0?r.bankrollDelta:r.bidderIndex===bySeat?r.bankrollDelta:0),0)}})}
function lineGraph(){const data=session?.plHistory||[];if(!data.length)return'<div class="empty-state">No completed contract results yet.</div>';const W=600,H=180,pad=24,all=data.flatMap(d=>d.values),max=Math.max(5,...all.map(Math.abs)),colors=['#f0ad45','#63d1a3','#ef756c','#83acf5','#bd8ad8'];let lines=colors.map((color,i)=>{let points=data.map((d,n)=>`${pad+n*(W-2*pad)/Math.max(1,data.length-1)},${H/2-d.values[i]/max*(H/2-pad)}`).join(' ');return`<polyline fill="none" stroke="${color}" stroke-width="3" points="${points}"/>`}).join('');return `<svg viewBox="0 0 ${W} ${H}" class="pl-graph" role="img" aria-label="Profit and loss by hand"><line x1="${pad}" y1="${H/2}" x2="${W-pad}" y2="${H/2}" stroke="#84918c" stroke-dasharray="4 4"/>${lines}</svg><div class="legend">${session.players.map((p,i)=>`<span><i style="background:${colors[i]}"></i>${esc(p.name)}</span>`).join('')}</div>`}
function breakdownTable(records){const rows=contractGroups(records,0);return `<div class="breakdown-list">${rows.map(x=>`<div class="breakdown-row"><span>${x.kind[0].toUpperCase()+x.kind.slice(1)}</span><b>${x.wins}/${x.rows.length}</b><span>${pct(x.wins,x.rows.length)}%</span><strong>${signed(x.pl)}</strong></div>${x.kind!=='three'?['with','without'].map(w=>{const v=x.rows.filter(r=>r.usesFloater===(w==='with'));if(!v.length)return'';return`<div class="breakdown-sub"><span>${w}</span><b>${v.filter(r=>r.made).length}/${v.length}</b><span>${pct(v.filter(r=>r.made).length,v.length)}%</span><strong>${signed(v.reduce((n,r)=>n+r.bankrollDelta,0))}</strong></div>`}).join(''):''}`).join('')}</div>`}
function outcomeBreakdown(records){const kinds=['three','four','nap','napoleon'];return `<div class="outcomes">${kinds.map(k=>{const rows=records.filter(r=>r.bidKind===k),forYou=rows.filter(r=>r.bidderIndex===0),against=rows.filter(r=>r.bidderIndex!==0),made=forYou.filter(r=>r.made).length,lost=forYou.length-made,defended=against.filter(r=>!r.made).length,failed=against.length-defended,actual=rows.reduce((n,r)=>n+r.bankrollDelta,0),base=rows.reduce((n,r)=>n+r.baselineDelta,0);return`<div class="outcome-row"><b>${k[0].toUpperCase()+k.slice(1)}</b><div class="stacked"><i class="mint" style="width:${pct(made,rows.length)}%"></i><i class="coral" style="width:${pct(lost,rows.length)}%"></i><i class="blue" style="width:${pct(defended,rows.length)}%"></i><i class="purple" style="width:${pct(failed,rows.length)}%"></i></div><small>Won ${made} · Lost ${lost} · Defended ${defended} · Defense lost ${failed}</small><small>Actual ${signed(actual)} · Base ${signed(base)}</small></div>`}).join('')}</div><p class="muted-note">Base excludes kitty transfers and doubles. Stacks show the share of outcomes across all contracts of each type.</p>`}
function statsModal(){const wins=handRecords.filter(r=>r.bidderIndex===0&&r.made).length,net=handRecords.reduce((n,r)=>n+r.bankrollDelta,0),read=handRecords.filter(r=>r.bidderIndex===0).map(r=>r.estimatedChance),avg=read.length?Math.round(read.reduce((a,b)=>a+b,0)/read.length*100):0,records=handRecords.slice(0,25);return `<div class="modal-backdrop"><section class="modal stats-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-header"><div><div class="section-kicker">YOUR TABLE RECORD</div><h2 id="modal-title">Your record</h2></div><button class="done-button" data-action="close-modal">Done</button></header><div class="modal-content"><section class="record-hero"><div class="section-kicker">ROUND WIN RATE</div><b class="win-rate">${pct(wins,session?.handNumber||0)}<small>%</small></b><div class="hero-stats"><span><b>HANDS</b>${session?.handNumber||0}</span><span><b>NET</b>${signed(net)}</span><span><b>AVG READ</b>${avg}%</span></div></section><section class="record-section"><div class="section-title"><div><span class="section-kicker">RECENT HANDS</span><h3>At the table</h3></div></div>${records.length?`${(expandedRecent?records:records.slice(0,1)).map(recentRow).join('')}${records.length>1?`<button class="text-action" data-action="toggle-recent">${expandedRecent?'Show less':'Show recent hands'}</button>`:''}`:'<div class="empty-state">No completed contracts yet.</div>'}</section><section class="record-section"><div class="section-title"><div><span class="section-kicker">TABLE TRAJECTORY</span><h3>Profit / loss by hand</h3></div></div>${lineGraph()}</section><section class="record-section"><div class="section-title"><div><span class="section-kicker">BID BREAKDOWN</span><h3>Your success by contract</h3></div></div>${handRecords.some(r=>r.bidderIndex===0)?breakdownTable(handRecords):'<div class="empty-state">You have not won a contract yet.</div>'}</section><section class="record-section"><div class="section-title"><div><span class="section-kicker">BID OUTCOMES</span><h3>For and against you</h3></div></div>${handRecords.length?outcomeBreakdown(handRecords):'<div class="empty-state">No bid outcomes to show yet.</div>'}</section><section class="record-section"><div class="section-title"><div><span class="section-kicker">GAME PROFIT / LOSS</span><h3>Since this game began</h3></div></div>${session?session.players.map((p,i)=>`<div class="money-row"><span>${esc(p.name)}</span><b>${signed(session.gamePL[i])}</b></div>`).join(''):'<div class="empty-state">Start a game to track table P/L.</div>'}<p class="muted-note">Cash infusions and original 100p stakes are excluded from game profit.</p></section>${session?.formerPlayers.length?`<section class="record-section"><div class="section-title"><div><span class="section-kicker">FORMER PLAYERS</span><h3>Players who left</h3></div></div>${session.formerPlayers.map(p=>`<div class="money-row"><span>${esc(p.name)} · ${esc(p.skill)}</span><b>${signed(p.profitLoss)}</b></div>`).join('')}</section>`:''}<button class="text-action danger-action" data-action="clear-record">Clear local record</button></div></section></div>`}
function botModal(){const i=botRecordSeat,records=session.botRecords[i]||[],groups=new Map();records.forEach(r=>{if(!groups.has(r.bidTitle))groups.set(r.bidTitle,[]);groups.get(r.bidTitle).push(r)});const rows=[...groups.entries()].map(([title,rs])=>{const wins=rs.filter(r=>r.made).length;return`<div class="breakdown-row"><span>${esc(title)}</span><b>${wins}/${rs.length}</b><span>${pct(wins,rs.length)}%</span><strong>${signed(rs.reduce((n,r)=>n+r.bankrollDelta,0))}</strong></div>`}).join('');return `<div class="modal-backdrop"><section class="modal bot-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-header"><div><div class="section-kicker">BOT RECORD</div><h2 id="modal-title">${esc(session.players[i].name)}</h2></div><button class="done-button" data-action="close-modal">Done</button></header><div class="modal-content"><p class="muted-note">Skill · ${esc(configs[i].skill[0].toUpperCase()+configs[i].skill.slice(1))}</p><section class="record-section"><div class="section-title"><div><span class="section-kicker">BID BREAKDOWN</span><h3>Success by contract</h3></div></div>${rows?`<div class="breakdown-list">${rows}</div>`:'<div class="empty-state">This bot has no completed contracts yet.</div>'}</section></div></section></div>`}
function startNewFromSettings(){cancelBots();session=null;modal=null;screen='welcome';save();render()}
function actionClick(action,el){switch(action){case'continue':session=store.session;trackGameEvent('game_resumed',{game_phase:session.phase});screen='game';modal=null;render();pumpBots();break;case'start-game':configs=configs.map((c,i)=>({...c,name:c.name||names0[i]}));freshGame();break;case'stats':modal='stats';render();break;case'settings':modal='settings';cancelBots();render();break;case'close-modal':modal=null;render();if(screen==='game')pumpBots();break;case'inspect':if(inspect(0)){render();pumpBots()}break;case'discard-floater':replaceCard(0,session.floater);render();pumpBots();break;case'reveal':session.reveal=true;save();render();break;case'next-hand':nextHand();break;case'replenish':replenish();break;case'replace':replaceUnderfunded();break;case'new-title':startNewFromSettings();break;case'start-new-title':startNewFromSettings();break;case'exit-title':exitToTitle();break;case'toggle-recent':expandedRecent=!expandedRecent;render();break;case'clear-record':handRecords=[];save();render();break;case'reset-preset':{const i=+el.dataset.seat,c=configs[i];c.personality=[...PRESETS[c.basePreset].values];save();render();break}case'export-diagnostics':exportDiagnostics();break;}}
function onClick(e){
 if(modal){
  const button=e.target.closest('.modal button[data-action]');
  if(button&&!button.disabled)actionClick(button.dataset.action,button);
  return;
 }
 const target=e.target.closest('button,.seat[data-seat]');
 if(!target||target.disabled)return;
 if(target.dataset.action){actionClick(target.dataset.action,target);return}
 if(target.dataset.bid){if(screen!=='game'||session.phase!=='bidding'||session.currentBidder!==0)return;if(target.dataset.bid==='pass'){commitBid(0,newBid('pass'));return}const [kind,variant]=target.dataset.bid.split(':');commitBid(0,newBid(kind,variant==='with'));return}
 if(target.dataset.card){if(screen!=='game')return;const c=session.players[0].hand.find(x=>x.id===target.dataset.card);if(!c)return;if(session.phase==='discard'&&session.winningPlayer===0){replaceCard(0,c);render();pumpBots()}else if(session.phase==='playing'&&session.currentPlayer===0){if(!legalCards(0).some(x=>x.id===c.id)){session.message='You must follow suit when you can.';render();return}playCard(0,c);pumpBots()}return}
 if(target.matches('.seat[data-seat]')){const i=+target.dataset.seat;if(i!==0){botRecordSeat=i;modal='bot-record';cancelBots();render()}}
}
function onSettingChange(e){const node=e.target;if(!node.dataset.setting)return;const i=+node.dataset.seat,c=configs[i],editor=node.closest('.opponent-editor');if(node.dataset.setting==='name'){const value=node.value.trim();if(value){c.name=value;if(session)session.players[i].name=value;editor?.querySelector('h3')?.replaceChildren(document.createTextNode(value))}}else if(node.dataset.setting==='preset'){c.basePreset=node.value;c.personality=[...PRESETS[node.value].values];const preset=PRESETS[node.value];if(editor){editor.querySelector('.config-status').textContent=preset.title;editor.querySelector('.preset-description').textContent=preset.description;editor.querySelector('.reset-preset').textContent=`Reset to ${preset.title}`;editor.querySelectorAll('[data-setting="slider"]').forEach((slider,n)=>{slider.value=String(c.personality[n]);slider.parentElement.querySelector('output').textContent=`${c.personality[n]}%`})}}else if(node.dataset.setting==='skill')c.skill=node.value;else if(node.dataset.setting==='diagnostics'&&session)session.captureDiagnostics=node.checked;save()}
function onSettingInput(e){const node=e.target;if(node.dataset.setting!=='slider')return;const i=+node.dataset.seat,n=+node.dataset.index,value=+node.value;configs[i].personality[n]=value;node.parentElement.querySelector('output').textContent=`${value}%`;save()}
function exportDiagnostics(){const blob=new Blob([JSON.stringify(session.diagnostics,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='kitty-nap-bot-diagnostics.json';a.click();URL.revokeObjectURL(url)}
function animateTransfers(transfers){if(matchMedia('(prefers-reduced-motion: reduce)').matches){announce(transfers.map(t=>`${t.amount} pennies transferred`).join('. '));return}const fadeAt=1100+Math.max(0,transfers.length-1)*200;requestAnimationFrame(()=>transfers.forEach((t,n)=>{const from=t.from==null?document.querySelector('.pot-label'):document.querySelector(`.seat[data-seat="${t.from}"]`),to=t.to==null?document.querySelector('.pot-label'):document.querySelector(`.seat[data-seat="${t.to}"]`);if(!from||!to)return;const a=from.getBoundingClientRect(),b=to.getBoundingClientRect(),chip=document.createElement('div');chip.className='chip-flight';chip.textContent=`${t.amount===1?'p':t.amount}`;chip.style.left=`${a.left+a.width/2-11}px`;chip.style.top=`${a.top+a.height/2-11}px`;document.body.append(chip);setTimeout(()=>chip.style.transform=`translate(${b.left+b.width/2-a.left-a.width/2}px,${b.top+b.height/2-a.top-a.height/2}px)`,n*200);setTimeout(()=>chip.style.opacity='0',fadeAt);setTimeout(()=>chip.remove(),fadeAt+350)}))}
function animateSettlement(winner,made,bid,before,kittyBefore){const pay=effectivePayment(bid),events=[];if(made){for(let i=0;i<5;i++)if(i!==winner){const amount=Math.min(pay,before[i]);if(amount)events.push({from:i,to:winner,amount})}if((bid.kind==='nap'||bid.kind==='napoleon')&&kittyBefore>0)events.push({from:null,to:winner,amount:kittyBefore});}else{const amount=Math.min(pay*4,before[winner]);if(amount)events.push({from:winner,to:null,amount})}if(events.length)animateTransfers(events)}
function announce(text){announcer.textContent='';setTimeout(()=>announcer.textContent=text,10)}
window.addEventListener('resize',positionSpeechBubbles);
root.addEventListener('click',onClick);root.addEventListener('change',onSettingChange);root.addEventListener('input',onSettingInput);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal){modal=null;render();pumpBots();return}if(!modal&&(e.key==='Enter'||e.key===' ')&&e.target?.matches?.('.seat[data-seat]')){e.preventDefault();if(+e.target.dataset.seat!==0){botRecordSeat=+e.target.dataset.seat;modal='bot-record';cancelBots();render()}}});
if(session){screen='welcome';store.session=session}else screen='welcome';render();
window.KittyNapWeb={get session(){return session},get screen(){return screen},start:freshGame,sortHand,legalCards:()=>session?legalCards(0):[],botBidForHand:(hand,current=null,cfg={skill:'advanced',personality:[50,50,50,50,50]},kitty=0)=>chooseBotBidForHand(hand,current?newBid(current.kind,current.order%2===0):null,cfg,kitty),nextHand};
})();
