import {_electron as electron} from 'playwright';
import {mkdtemp,mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {WebSocketServer} from 'ws';
import assert from 'node:assert/strict';

const data=await mkdtemp(join(tmpdir(),'sidecast-hidden-users-'));
const fixture=new WebSocketServer({host:'127.0.0.1',port:0});await once(fixture,'listening');
fixture.on('connection',ws=>{ws.send(JSON.stringify({request:'Hello',info:{version:'1.0.7'}}));ws.on('message',raw=>{const r=JSON.parse(raw);ws.send(JSON.stringify({id:r.id,status:'ok',info:{version:'1.0.7'},events:{Twitch:['ChatMessage'],YouTube:['Message']}}));});});
const options={...(process.env.SIDECAST_EXECUTABLE?{executablePath:resolve(process.env.SIDECAST_EXECUTABLE)}:{}),args:process.env.SIDECAST_EXECUTABLE?[]:['.'],env:{...process.env,SIDECAST_DATA_DIR:data,SIDECAST_SOURCE_PORT:'0'}};
let app;
async function launch(){app=await electron.launch(options);await app.firstWindow();for(let i=0;i<100;i++){const p=app.windows().find(p=>p.url().includes('/index.html'));if(p){await p.waitForFunction(()=>!!window.sidecast);return p;}await new Promise(r=>setTimeout(r,50));}throw Error('Control window unavailable');}
let sequence=0;
function send(platform,userId,name,text){const source=platform==='youtube'?'YouTube':'Twitch';for(const ws of fixture.clients)ws.send(JSON.stringify({event:{source,type:source==='Twitch'?'ChatMessage':'Message'},data:{messageId:'hidden-'+(++sequence),user:{id:userId,name},text}}));}
try{
 let control=await launch();const errors=[];control.on('pageerror',e=>errors.push(e.message));
 assert.equal(await control.evaluate(()=>typeof window.sidecast.hideChatUser),'function','Hide IPC must exist');
 await control.evaluate(async port=>{const s=await window.sidecast.getState();s.settings.connection.port=port;s.settings.profiles[0].theme='frontier';await window.sidecast.saveSettings(s.settings);await window.sidecast.connection('connect','');await window.sidecast.windowAction('show');},fixture.address().port);
 await control.waitForFunction(async()=>(await window.sidecast.getState()).snapshot.status.state==='connected');
 let overlay;for(let i=0;i<100;i++){overlay=app.windows().find(p=>p.url().includes('desktop=1'));if(overlay)break;await new Promise(r=>setTimeout(r,50));}assert.ok(overlay);overlay.on('pageerror',e=>errors.push(e.message));await overlay.waitForFunction(()=>!!window.sidecast);
 const state=await control.evaluate(()=>window.sidecast.getState());
 const created=app.waitForEvent('window');await app.evaluate(({BrowserWindow},url)=>{const w=new BrowserWindow({width:400,height:700,show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});w.loadURL(url);},state.urls.chat);
 const browser=await created;browser.on('pageerror',e=>errors.push(e.message));
 send('twitch','bot-1','Nightbot','Bot message one');send('twitch','viewer-1','balkn','A real viewer');send('youtube','bot-1','Nightbot','Different platform');
 await browser.getByText('Bot message one',{exact:true}).waitFor();await overlay.getByText('Bot message one',{exact:true}).waitFor();
 assert.equal(await browser.locator('.hide-chat-user').count(),0,'Browser source must not have moderation controls');
 const stale=(await control.evaluate(()=>window.sidecast.getState())).settings;
 await control.evaluate(()=>window.sidecast.windowAction('lock'));
 await overlay.waitForFunction(()=>!document.body.classList.contains('editing'));
 assert.equal(await overlay.locator('.hide-chat-user:visible').count(),0,'Locked overlay must not show hide buttons');
 const botId=await control.evaluate(async()=>(await window.sidecast.getState()).snapshot.messages.find(m=>m.text==='Bot message one').id);
 assert.match(await overlay.evaluate(async id=>{try{await window.sidecast.hideChatUser(id);return 'allowed';}catch(e){return e.message;}},botId),/locked|unlock|not allowed/i);
 await control.evaluate(()=>window.sidecast.windowAction('unlock'));
 await overlay.getByRole('button',{name:'Hide messages from Nightbot',exact:true}).first().click();
 await browser.getByText('Bot message one',{exact:true}).waitFor({state:'detached'});
 assert.equal(await browser.getByText('Different platform',{exact:true}).count(),1);
 assert.equal(await browser.getByText('A real viewer',{exact:true}).count(),1);
 send('twitch','bot-1','RenamedBot','Hidden renamed account');send('twitch','different-id','Nightbot','Different account same name');
 await browser.getByText('Different account same name',{exact:true}).waitFor();
 assert.equal(await browser.getByText('Hidden renamed account',{exact:true}).count(),0);
 await control.evaluate(s=>window.sidecast.saveSettings(s),stale);
 assert.equal((await control.evaluate(()=>window.sidecast.getState())).settings.hiddenUsers.length,1,'Stale settings must not erase hidden users');
 await control.getByRole('button',{name:'Connection',exact:true}).click();
 await control.locator('#hidden-users-list').getByText('Nightbot',{exact:true}).waitFor();
 assert.equal(JSON.parse(await readFile(join(data,'settings.json'),'utf8')).settings.hiddenUsers.length,1);
 await mkdir('test-results',{recursive:true});await control.locator('#hidden-users-panel').screenshot({path:'test-results/hidden-users-settings.png'});await overlay.screenshot({path:'test-results/hidden-users-overlay.png',omitBackground:true});
 await app.close();app=null;control=await launch();
 assert.equal((await control.evaluate(()=>window.sidecast.getState())).settings.hiddenUsers.length,1,'Hidden users survive app restart');
 await control.getByRole('button',{name:'Connection',exact:true}).click();await control.locator('#hidden-users-list').getByRole('button',{name:/Unhide/}).click();
 await control.waitForFunction(async()=>(await window.sidecast.getState()).settings.hiddenUsers.length===0);
 await control.evaluate(()=>window.sidecast.connection('connect',''));await control.waitForFunction(async()=>(await window.sidecast.getState()).snapshot.status.state==='connected');
 send('twitch','bot-1','Nightbot','Visible again');await control.waitForFunction(async()=>(await window.sidecast.getState()).snapshot.messages.some(m=>m.text==='Visible again'));
 assert.equal(JSON.parse(await readFile(join(data,'settings.json'),'utf8')).settings.hiddenUsers.length,0);
 assert.deepEqual(errors,[]);
 console.log('PASS: unlocked-only X, IPC lock guard, shared browser filtering, ID/rename/platform isolation, stale-save protection, settings list, disk persistence, restart and Unhide.');
}finally{await app?.close();for(const client of fixture.clients)client.close();await new Promise(r=>fixture.close(r));}
