import {_electron as electron,webkit} from 'playwright';
import {mkdtemp,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const data=await mkdtemp(join(tmpdir(),'sidecast-frontier-'));
const app=await electron.launch({...(process.env.SIDECAST_EXECUTABLE?{executablePath:resolve(process.env.SIDECAST_EXECUTABLE)}:{}),args:process.env.SIDECAST_EXECUTABLE?[]:['.'],env:{...process.env,SIDECAST_DATA_DIR:data,SIDECAST_SOURCE_PORT:'0'}});
let browser;
try{
 await app.firstWindow();let control;
 for(let i=0;i<100;i++){control=app.windows().find(p=>p.url().includes('/index.html'));if(control)break;await new Promise(r=>setTimeout(r,100));}
 const errors=[];control.on('pageerror',e=>errors.push(e.message));
 await control.getByRole('button',{name:'Select Frontier',exact:true}).click();
 await control.locator('#save-status').filter({hasText:'Saved'}).waitFor();
 await control.reload();await control.locator('[data-theme-choice="frontier"].selected').waitFor();
 await control.evaluate(async()=>{const s=await window.sidecast.getState(),p=s.settings.profiles[0];p.alertPlacement='both';p.topAligned=true;p.alertDurations.raid=30;await window.sidecast.saveSettings(s.settings);await window.sidecast.testEvent('chat');await window.sidecast.testEvent('raid');});
 const state=await control.evaluate(()=>window.sidecast.getState());assert.equal(state.settings.profiles[0].theme,'frontier');
 browser=await webkit.launch({headless:true});const chat=await browser.newPage({viewport:{width:400,height:700}}),alerts=await browser.newPage({viewport:{width:1280,height:720}}),tablet=await browser.newPage({viewport:{width:820,height:1180},isMobile:true,hasTouch:true});
 for(const [page,url] of [[chat,state.urls.chat],[alerts,state.urls.alerts],[tablet,state.urls.chat+'&tablet=1']]){
  page.on('pageerror',e=>errors.push(e.message));await page.goto(url);await page.locator('.alert-card').waitFor();
  assert.equal(await page.locator('#live-content').getAttribute('data-theme'),'frontier');
  assert.equal(await page.locator('.alert-name').innerText(),'balkn');
 }
 assert.match(await chat.locator('.chat-heading').innerText(),/SALOON CHAT/);
 assert.equal(await chat.locator('.centered-alert-slot').isVisible(),false);
 assert.equal(await alerts.locator('.chat-box').isVisible(),false);
 assert.equal(await alerts.locator('.alert-card').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
 assert.equal(await alerts.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
 await mkdir('test-results',{recursive:true});
 await chat.screenshot({path:'test-results/frontier-chat.png',omitBackground:true,animations:'disabled'});
 await alerts.screenshot({path:'test-results/frontier-alert.png',omitBackground:true,animations:'disabled'});
 await alerts.addStyleTag({content:'body.overlay-page{background:linear-gradient(150deg,#615a44,#282e29 55%,#161e20)!important}'});
 await alerts.screenshot({path:'test-results/frontier-alert-preview.png',animations:'disabled'});
 await tablet.screenshot({path:'test-results/frontier-tablet.png',animations:'disabled'});
 await control.locator('.theme-grid').screenshot({path:'test-results/frontier-picker.png',animations:'disabled'});
 // Editing the title updates the same theme immediately, renders literal text and persists.
 await control.locator('#chatTitle').fill('<b>balkn 🎮</b>');await control.locator('#chatTitle').blur();
 await chat.waitForFunction(()=>document.querySelector('.chat-title-text')?.textContent==='<b>balkn 🎮</b>');
 assert.equal(await chat.locator('.chat-heading b').count(),0);
 await control.reload();assert.equal(await control.locator('#chatTitle').inputValue(),'<b>balkn 🎮</b>');
 await control.locator('#chatTitle').fill('');await control.locator('#chatTitle').blur();
 await chat.waitForFunction(()=>document.querySelector('.chat-title-text')?.textContent==='SALOON CHAT');
 // Independent looks must survive a save/reload; header size follows font size.
 await control.locator('#appearance-linked').uncheck();await control.locator('#save-status').filter({hasText:'Saved'}).waitFor();
 await control.getByRole('button',{name:'Select Vice',exact:true}).click();await control.locator('#save-status').filter({hasText:'Saved'}).waitFor();
 const saved=await control.evaluate(()=>window.sidecast.getState());assert.equal(saved.settings.profiles[0].appearance.desktop.theme,'vice');assert.equal(saved.settings.profiles[0].appearance.browser.theme,'frontier');
 await control.locator('#chatTitle').fill('Desktop chat');await control.locator('#chatTitle').blur();
 await control.locator('#save-status').filter({hasText:'Saved'}).waitFor();
 assert.equal(await chat.locator('.chat-title-text').textContent(),'SALOON CHAT');
 const titles=await control.evaluate(()=>window.sidecast.getState());assert.equal(titles.settings.profiles[0].appearance.desktop.chatTitle,'Desktop chat');assert.equal(titles.settings.profiles[0].appearance.browser.chatTitle,'');
 const before=await chat.locator('.chat-heading').evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
 await control.evaluate(async()=>{const s=await window.sidecast.getState();Object.assign(s.settings.profiles[0].appearance.browser,{fontSize:32,accent:'#e4ae67',viewerCounts:{enabled:true,platforms:{twitch:true,youtube:true}}});await window.sidecast.saveSettings(s.settings);});
 await chat.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('.chat-heading')).fontSize)>20);
 assert.ok(await chat.locator('.chat-heading').evaluate(e=>parseFloat(getComputedStyle(e).fontSize))>before);
 await chat.setViewportSize({width:280,height:700});assert.equal(await chat.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(await chat.locator('#live-content').evaluate(e=>getComputedStyle(e).getPropertyValue('--accent').trim()),'#e4ae67');
 await control.reload();const restored=await control.evaluate(()=>window.sidecast.getState());assert.equal(restored.settings.profiles[0].appearance.browser.theme,'frontier');
 assert.deepEqual(errors,[]);
 console.log('PASS: Frontier selection/persistence, WebKit chat/compact/fullscreen/tablet, transparent fullscreen, independent output looks, scalable header and custom accent');
}finally{await browser?.close();await app.close();}
