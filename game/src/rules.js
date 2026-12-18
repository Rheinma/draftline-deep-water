// DRAFTLINE rules engine: pure state transitions, no rendering, no DOM.
// The same code drives the browser game, the AI opponent and the balance
// simulation in tools/simulate.mjs, so the tutorial can never drift from play.
//
// Core rule: a ship attacks at the end of its owner's turn only while its
// effective DRAFT is no deeper than the current TIDE. The tide follows a
// public cycle and the next three values are always forecast, so heavy ships
// are a plan, not a gamble. Tide spells last one full rotation (your attack
// and the reply): raising the water floats your Hulk now and the enemy
// Galleon next; dropping it grounds their fleet and yours. Ship traits bend
// that timing: SCOUT draws in shallow water, PILOT lightens neighbours, RAM
// punishes grounded hulls, SHOAL thrives at low tide, BULWARK shores up the
// Harbor, REFLOAT surges when rising water lifts it, WAKE splashes through.
(function (root) {
  'use strict';
  var CARD_BY_ID = (root.DL && root.DL.CARD_BY_ID) ||
    (typeof require !== 'undefined' ? require('./cards.js').CARD_BY_ID : {});
  var CARD_IDS = Object.keys(CARD_BY_ID);
  var VOYAGES = [
    { id: 'standard', name: 'Harbourmaster', sub: 'Standard Chart',
      tideCycle: [3,4,5,4,3,2,1,2], enemyHarbor: 23, enemyDeck: {} },
    { id: 'raiders', name: 'Shoal Raiders', sub: 'Spring-Ebb Ambush',
      tideCycle: [2,1,2,4,5,3,2,3], enemyHarbor: 24,
      enemyDeck: { 'reed-skiff':3,'net-dory':3,'salt-sloop':3,'tide-down':3,
        'leviathan-hulk':1,'anchor-galleon':1,'brine-brigantine':1,'storm':1 } },
    { id: 'armada', name: 'Grand Armada', sub: 'King-Tide Swell',
      tideCycle: [3,4,5,4,4,3,2,3], enemyHarbor: 19,
      enemyDeck: { 'lantern-cutter':3,'brine-brigantine':3,'anchor-galleon':3,
        'tide-up':3,'leviathan-hulk':2,'reed-skiff':1,'net-dory':1,
        'salt-sloop':1,'tide-down':1 } }
  ];
  var TIDE_CYCLE = VOYAGES[0].tideCycle;
  var HARBOR_MAX = 20, LANES = 3, HAND_START = 5, HAND_MAX = 8, COIN_MAX = 6;
  function voyageById(id){ for(var i=0;i<VOYAGES.length;i++) if(VOYAGES[i].id===id) return VOYAGES[i]; return VOYAGES[0]; }
  function mulberry32(seed){ var a=seed>>>0; return function(){ a|=0; a=a+0x6D2B79F5|0;
    var t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return ((t^(t>>>14))>>>0)/4294967296; }; }
  function buildDeck(rng,voyage,who){ var deck=[];
    CARD_IDS.forEach(function(id){ var n=2;
      if(who===1 && voyage.enemyDeck[id]!=null) n=voyage.enemyDeck[id];
      for(var i=0;i<n;i++) deck.push(id); });
    for(var i=deck.length-1;i>0;i--){ var j=Math.floor(rng()*(i+1));
      var t=deck[i]; deck[i]=deck[j]; deck[j]=t; } return deck; }
  function newPlayer(rng,voyage,who,maxHarbor){ var deck=buildDeck(rng,voyage,who);
    return { harbor:maxHarbor, maxHarbor:maxHarbor, deck:deck,
      hand:deck.splice(0,HAND_START), lanes:[null,null,null], coins:0,
      fatigue:0, shipsSunk:0 }; }
  function newGame(seed,voyageId){ var voyage=voyageById(voyageId);
    var rng=mulberry32(seed==null?(Math.random()*1e9)|0:seed);
    var state={ seed:seed, voyage:voyage.id,
      players:[newPlayer(rng,voyage,0,HARBOR_MAX),newPlayer(rng,voyage,1,voyage.enemyHarbor)],
      turn:0, tideMods:[], winner:null, log:[] };
    state._rng=rng; startTurn(state); return state; }
  function roundOf(s){ return Math.floor(s.turn/2)+1; }
  function activePlayer(s){ return s.turn%2; }
  function cycleOf(s){ return voyageById(s.voyage).tideCycle; }
  function naturalTide(s,ahead){ var c=cycleOf(s);
    return c[(roundOf(s)-1+(ahead||0))%c.length]; }
  function modAt(s,turn){ var sum=0;
    (s.tideMods||[]).forEach(function(m){ if(turn<=m.untilTurn) sum+=m.delta; }); return sum; }
  function tideAtTurn(s,turn){ var c=cycleOf(s), round=Math.floor(turn/2)+1;
    return Math.max(1,Math.min(5,c[(round-1)%c.length]+modAt(s,turn))); }
  function tideNow(s){ return tideAtTurn(s,s.turn); }
  function tideAtNextTurn(s){ return tideAtTurn(s,s.turn+1); }
  function tideForecast(s){ return [naturalTide(s,1),naturalTide(s,2),naturalTide(s,3)]; }
  function effectiveDraft(s,who,lane){ var ship=s.players[who].lanes[lane];
    if(!ship) return null; var d=ship.draft;
    [lane-1,lane+1].forEach(function(l){ var n=s.players[who].lanes[l];
      if(n&&n.cardId==='lantern-cutter') d-=1; });
    return Math.max(1,d); }
  function shipIsAfloat(ship,tide){ return ship.draft<=tide; }
  function isAfloat(s,who,lane,tide){ var d=effectiveDraft(s,who,lane);
    return d!=null && d<=(tide==null?tideNow(s):tide); }
  function effectivePower(s,who,lane,tide){ var ship=s.players[who].lanes[lane];
    if(!ship) return 0; var t=tide==null?tideNow(s):tide, power=ship.power;
    if(ship.cardId==='reef-runner'&&t<=2) power+=1;
    if(ship.cardId==='anchor-galleon'&&ship.refloatBonus) power+=2;
    if(ship.cardId==='salt-sloop'){ var foe=s.players[1-who].lanes[lane];
      if(foe&&!isAfloat(s,1-who,lane,t)) power+=2; }
    return power; }
  function refreshAfloat(s,events){
    for(var who=0;who<2;who++) for(var lane=0;lane<LANES;lane++){
      var ship=s.players[who].lanes[lane]; if(!ship) continue;
      var now=isAfloat(s,who,lane);
      if(ship.wasAfloat===false&&now&&ship.cardId==='anchor-galleon'){
        ship.refloatBonus=true;
        if(events) events.push({type:'refloat',who:who,lane:lane}); }
      ship.wasAfloat=now; } }
  function startTurn(s){ var p=s.players[activePlayer(s)];
    p.coins=Math.min(COIN_MAX,roundOf(s)+1);
    if(s.turn===1) p.coins+=1;
    if(s.turn>=2) drawCard(s,activePlayer(s));
    refreshAfloat(s,null); }
  function drawCard(s,who){ var p=s.players[who];
    if(p.deck.length===0){ p.fatigue+=1; p.harbor-=p.fatigue;
      s.log.push({type:'fatigue',who:who,amount:p.fatigue});
      checkWinner(s); return null; }
    var card=p.deck.pop();
    if(p.hand.length<HAND_MAX) p.hand.push(card);
    else s.log.push({type:'burn',who:who,card:card});
    return card; }
  function checkWinner(s){ if(s.winner!==null) return;
    var a=s.players[0].harbor,b=s.players[1].harbor;
    if(a<=0&&b<=0) s.winner='draw'; else if(b<=0) s.winner=0;
    else if(a<=0) s.winner=1; }
  function snapshot(ship){ return ship?{cardId:ship.cardId,name:ship.name,
    power:ship.power,hull:ship.hull,maxHull:ship.maxHull,draft:ship.draft}:null; }
  function playCard(s,who,play){
    if(s.winner!==null||who!==activePlayer(s)) return null;
    var p=s.players[who], cardId=p.hand[play.handIndex];
    if(!cardId) return null;
    var card=CARD_BY_ID[cardId];
    if(card.cost>p.coins) return null;
    var events=[];
    if(card.kind==='ship'){
      if(play.lane==null||play.lane<0||play.lane>=LANES) return null;
      var occupant=p.lanes[play.lane];
      var allFull=p.lanes.every(function(x){return !!x;});
      if(occupant&&!(allFull&&!isAfloat(s,who,play.lane))) return null;
      if(occupant) events.push({type:'refit',who:who,lane:play.lane,replaced:snapshot(occupant)});
      p.lanes[play.lane]={cardId:card.id,name:card.name,power:card.power,
        hull:card.hull,maxHull:card.hull,draft:card.draft,bornTurn:s.turn,
        wasAfloat:null,refloatBonus:false};
      events.push({type:'deploy',who:who,lane:play.lane,cardId:card.id});
      var afloat=isAfloat(s,who,play.lane);
      p.lanes[play.lane].wasAfloat=afloat;
      if(card.id==='reed-skiff'&&tideNow(s)<=2){ drawCard(s,who);
        events.push({type:'scout',who:who,lane:play.lane}); }
      if(card.id==='brine-brigantine'&&afloat){
        p.harbor=Math.min(p.maxHarbor,p.harbor+2);
        events.push({type:'bulwark',who:who,lane:play.lane,amount:2}); }
      refreshAfloat(s,events);
    } else if(card.spell==='tideUp'||card.spell==='tideDown'){
      var delta=card.spell==='tideUp'?2:-2;
      s.tideMods=(s.tideMods||[]).filter(function(m){return s.turn<=m.untilTurn;});
      s.tideMods.push({delta:delta,untilTurn:s.turn+1,who:who});
      events.push({type:'tideSpell',who:who,delta:delta,tide:tideNow(s)});
      refreshAfloat(s,events);
    } else if(card.spell==='storm'){
      for(var w=0;w<2;w++) for(var l=0;l<LANES;l++){
        var sh=s.players[w].lanes[l];
        if(sh&&sh.draft>=4){ sh.hull-=2; var sunk=sh.hull<=0;
          events.push({type:'stormHit',who:w,lane:l,amount:2,sunk:sunk,
            sunkShip:sunk?snapshot(sh):null});
          if(sunk){ s.players[w].lanes[l]=null; s.players[who].shipsSunk++; } } }
      events.push({type:'storm',who:who}); refreshAfloat(s,events);
    } else if(card.spell==='repair'){
      if(play.target==='harbor'){
        p.harbor=Math.min(p.maxHarbor,p.harbor+3);
        events.push({type:'repairHarbor',who:who,amount:3});
      } else if(play.target&&p.lanes[play.target.lane]){
        var ship=p.lanes[play.target.lane];
        ship.hull=Math.min(ship.maxHull,ship.hull+3);
        events.push({type:'repairShip',who:who,lane:play.target.lane,amount:3});
      } else return null;
    }
    p.coins-=card.cost; p.hand.splice(play.handIndex,1);
    s.log.push({type:'play',who:who,cardId:card.id});
    return events; }
  function endTurn(s){ if(s.winner!==null) return [];
    var who=activePlayer(s),foe=1-who,tide=tideNow(s),events=[];
    refreshAfloat(s,events);
    for(var lane=0;lane<LANES;lane++){
      var ship=s.players[who].lanes[lane]; if(!ship) continue;
      if(!isAfloat(s,who,lane,tide)){
        events.push({type:'grounded',who:who,lane:lane}); continue; }
      var power=effectivePower(s,who,lane,tide);
      var target=s.players[foe].lanes[lane];
      if(target){ target.hull-=power; var sunk=target.hull<=0;
        events.push({type:'attackShip',who:who,lane:lane,amount:power,
          sunk:sunk,sunkShip:sunk?snapshot(target):null});
        if(sunk){ s.players[foe].lanes[lane]=null; s.players[who].shipsSunk++; }
        if(ship.cardId==='leviathan-hulk'){ s.players[foe].harbor-=2;
          events.push({type:'wake',who:who,lane:lane,amount:2}); }
      } else { s.players[foe].harbor-=power;
        events.push({type:'attackHarbor',who:who,lane:lane,amount:power}); }
      ship.refloatBonus=false; }
    refreshAfloat(s,null); checkWinner(s);
    if(s.winner===null){ s.turn+=1;
      s.tideMods=(s.tideMods||[]).filter(function(m){return s.turn<=m.untilTurn;});
      startTurn(s); checkWinner(s); }
    return events; }
  var api={VOYAGES:VOYAGES,voyageById:voyageById,TIDE_CYCLE:TIDE_CYCLE,
    HARBOR_MAX:HARBOR_MAX,LANES:LANES,HAND_START:HAND_START,HAND_MAX:HAND_MAX,
    COIN_MAX:COIN_MAX,mulberry32:mulberry32,newGame:newGame,roundOf:roundOf,
    activePlayer:activePlayer,naturalTide:naturalTide,tideNow:tideNow,
    tideAtNextTurn:tideAtNextTurn,tideAtTurn:tideAtTurn,tideForecast:tideForecast,
    shipIsAfloat:shipIsAfloat,isAfloat:isAfloat,effectiveDraft:effectiveDraft,
    effectivePower:effectivePower,playCard:playCard,endTurn:endTurn,drawCard:drawCard};
  root.DL=root.DL||{}; root.DL.rules=api;
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
