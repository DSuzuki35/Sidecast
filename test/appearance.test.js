import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSettings} from '../src/core/settings.js';
import {appearanceFor} from '../public/appearance.js';

test('custom chat titles normalize, survive persistence and remain independent per output',()=>{
 const p=normalizeSettings({profiles:[{chatTitle:'  Saloon\nChat  ',appearance:{linked:false,desktop:{chatTitle:'balkn 🎮'},browser:{chatTitle:'<b>Stream</b>'}}}]}).profiles[0];
 assert.equal(p.chatTitle,'Saloon Chat');
 assert.equal(appearanceFor(p,'desktop').chatTitle,'balkn 🎮');
 assert.equal(appearanceFor(p,'browser').chatTitle,'<b>Stream</b>');
 assert.deepEqual(normalizeSettings(JSON.parse(JSON.stringify({profiles:[p]}))).profiles[0],p);
 assert.equal(normalizeSettings().profiles[0].chatTitle,'');
 assert.equal(normalizeSettings({profiles:[{chatTitle:42}]}).profiles[0].chatTitle,'');
 assert.equal(normalizeSettings({profiles:[{chatTitle:'x'.repeat(100)}]}).profiles[0].chatTitle.length,60);
});

test('both alert placement survives normalization independently for each output',()=>{
 const p=normalizeSettings({profiles:[{alertPlacement:'both',appearance:{linked:false,desktop:{alertPlacement:'both'},browser:{alertPlacement:'center'}}}]}).profiles[0];
 assert.equal(p.alertPlacement,'both');assert.equal(appearanceFor(p,'desktop').alertPlacement,'both');assert.equal(appearanceFor(p,'browser').alertPlacement,'center');
 assert.equal(normalizeSettings({profiles:[{alertPlacement:'invalid'}]}).profiles[0].alertPlacement,'inline');
});
test('old profiles retain linked output appearance',()=>{
 const p=normalizeSettings({profiles:[{theme:'vice',fontSize:24,topAligned:true}]}).profiles[0];
 assert.equal(p.appearance.linked,true);assert.deepEqual(appearanceFor(p,'desktop'),appearanceFor(p,'browser'));assert.equal(appearanceFor(p).topAligned,true);
});
test('output styles stay separate while content and audio settings remain shared',()=>{
 const p=normalizeSettings({profiles:[{audio:{enabled:true},platforms:{kick:false},maxMessages:15,appearance:{linked:false,desktop:{theme:'vice',fontSize:22,topAligned:true},browser:{theme:'minimal',fontSize:14,topAligned:false,audio:{enabled:false},platforms:{kick:true}}}}]}).profiles[0];
 const desktop=appearanceFor(p,'desktop'),browser=appearanceFor(p,'browser');assert.equal(desktop.theme,'vice');assert.equal(browser.theme,'minimal');assert.equal(desktop.topAligned,true);assert.equal(browser.topAligned,false);assert.equal(browser.audio.enabled,true);assert.equal(browser.platforms.kick,false);assert.equal(browser.maxMessages,15);assert.equal('appearance' in browser,false);
});
