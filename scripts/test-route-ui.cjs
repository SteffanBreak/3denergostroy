// The route editor must respect the user's previous selection and camera.
'use strict';
require('./browser-probe.cjs')(function routeUI(){
 const errors=[],check=(ok,message)=>{if(!ok)errors.push(message)};
 const a=roomSites.find(o=>o.label==='301'),b=fieldRoom;
 const search=(q,selector='[role=option]')=>{
  query.value=q;query.dispatchEvent(new Event('input',{bubbles:true}));
  const hit=suggestions.querySelector(selector);check(!!hit,'Missing search destination '+q);hit?.click();
 };
 changeFloor(3);search('301');
 const before=JSON.stringify({...state}),layout=JSON.stringify(snapshotLayout(1));
 fromLift(a);
 check(routeStart?.lobby&&routeLegs.length===1,'Lift to 301');
 routeToggle.click();
 check(!routing&&JSON.stringify({...state})===before&&query.value==='301','Exit must return to the exact room and view');
 changeFloor(3);routeToggle.click();
 check(!query.value&&pickingStart&&query.placeholder.includes('Откуда'),'Start prompt');
 const lift=el('.route-lift');
 check(lift&&!lift.hidden&&lift.textContent.includes('3'),'One click from lift');
 lift?.click();
 check(routeStart?.lobby&&pickingEnd&&query.placeholder.includes('Куда'),'Lift starting point');
 if(!routeStart)setEndpoint(lobbyPoint(3),true);
 search('513','[data-room="513"]');
 check(routing&&routeDesk===b.id&&routeLegs.length===2&&!walkButton.disabled,'Cross-floor destination from search');
 el('.route-clear').click();
 check(!routeStart&&!routeDesk&&walkButton.hidden,'Reset route');
 search('каб. 301');
 check(pickingEnd&&!query.value&&routeStart===a,'First result becomes origin and clears the search');
 search('513-01');
 check(routeDesk==='513-01'&&routeLegs.length===2&&state.floor===3,'Seat destination');
 el('.route-swap').click();check(routeStart?.id==='513-01'&&state.floor===5,'Reverse route');
 el('.route-clear').click();
 search('лифт');
 check(pickingEnd&&routeStart?.lobby&&routeStart.floor===5,'Current floor lift from search');
 if(routing)routeToggle.click();
 fromLift(roomSites.find(r=>r.id==='3-r24'));
 check(!routeLegs.length&&walkButton.disabled&&routeMessage.textContent.includes('нет подтверждённого'),'Unverified path must not be announced as ready');
 routeToggle.click();
 check(JSON.stringify(snapshotLayout(1))===layout,'Route changed the layout');
 // A route is a temporary detour from the exact equipment card.
 const seat=seats().find(o=>!isStand(o)&&o.profile.devices.length),unit=seat.profile.devices[0];
 unit.name='QA-DEVICE-ROUTE';search(unit.name);
 check(selectedObject()===seat&&selectedUnit===unit.id,'open equipment from search');
 el('.seat-tabs').children[2].click();
 routeToggle.click();routeToggle.click();
 check(selectedUnit===unit.id&&selectedObject()===seat&&el('.seat-tabs [aria-pressed=true]')?.textContent==='Сеть','route must restore the network tab');
 // A freestanding printer has no desk profile. Its map marker must still work.
 const printer=addSite({kind:'printer',id:'printer-4-1',floor:4,x:2,y:2,customName:'QA-PRINT'});
 changeFloor(4);routeToggle.click();
 check([...destinationSelect.options].some(o=>o.value===printer.id),'Printer in destination list');
 setEndpoint(lobbyPoint(4),true);search('QA-PRINT');
 check(routing&&routeDesk===printer.id,'Printer as the destination');paint();
 return {errors};
});
