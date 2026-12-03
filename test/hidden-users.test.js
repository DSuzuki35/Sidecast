import test from 'node:test';
import assert from 'node:assert/strict';
import { chatUser, hiddenUserKey, isUserHidden, normalizeHiddenUsers } from '../src/core/hidden-users.js';

test('hidden users match stable account IDs across renames without hiding another same-name account',()=>{
 const hidden=[{platform:'twitch',userId:'Account-A',name:'Viewer'}];
 for(const [user,expected] of [
  [{platform:'twitch',userId:'Account-A',name:'Renamed'},true],
  [{platform:'twitch',userId:'Account-B',name:'Viewer'},false],
  [{platform:'twitch',userId:'account-a',name:'Viewer'},false],
  [{platform:'youtube',userId:'Account-A',name:'Viewer'},false],
  [{platform:'kick',userId:'Account-A',name:'Viewer'},false],
  [{platform:'twitch',name:' viewer '},true],
  [{platform:'twitch',name:'Another'},false],
 ]) assert.equal(isUserHidden(user,hidden),expected,JSON.stringify(user));
});

test('name-only hidden users match case insensitively when messages have or lack account IDs',()=>{
 const hidden=[{platform:'youtube',userId:'',name:'Some Viewer'}];
 assert.equal(isUserHidden({platform:'youtube',userId:'channel-123',name:'SOME VIEWER'},hidden),true);
 assert.equal(isUserHidden({platform:'youtube',name:'some viewer'},hidden),true);
 assert.equal(isUserHidden({platform:'twitch',name:'some viewer'},hidden),false);
 assert.equal(isUserHidden({platform:'youtube',name:'Some'},hidden),false);
 assert.equal(isUserHidden(null,hidden),false);
 assert.equal(isUserHidden({platform:'youtube',name:'Some Viewer'},null),false);
});

test('chat identity accepts only supported platforms and bounded clean string identifiers',()=>{
 assert.deepEqual(chatUser({platform:'kick',userId:' \u0000ID\u007f ',name:' \nViewer\t ',text:'ignored'}),{platform:'kick',userId:'ID',name:'Viewer'});
 assert.deepEqual(chatUser({platform:'twitch',userId:'id',name:null}),{platform:'twitch',userId:'id',name:''});
 assert.deepEqual(chatUser({platform:'youtube',name:'Viewer'}),{platform:'youtube',userId:'',name:'Viewer'});
 for(const value of [null,undefined,[],true,'Viewer',{}, {platform:'Twitch',userId:'id'}, {platform:'other',userId:'id'}, {platform:'twitch',userId:123}, {platform:'twitch',name:' Anonymous '},{platform:'twitch',name:'anonymous'},{platform:'twitch',name:'\u0000'}]) assert.equal(chatUser(value),null);
 const bounded=chatUser({platform:'twitch',userId:'u'.repeat(250),name:'n'.repeat(150)});
 assert.equal(bounded.userId.length,200);assert.equal(bounded.name.length,100);
 assert.deepEqual(chatUser({platform:'twitch',userId:'id',name:'Anonymous'}),{platform:'twitch',userId:'id',name:'Anonymous'});
});

test('hidden-user normalization removes invalid entries and deduplicates by ID or fallback name',()=>{
 const input=[null,{},'bad',{platform:'twitch',userId:'A',name:'Old'},{platform:'twitch',userId:'A',name:'New'},{platform:'twitch',userId:'a',name:'Old'},{platform:'youtube',userId:'A',name:'Old'},{platform:'kick',name:' Viewer '},{platform:'kick',name:'vIeWeR'},{platform:'kick',name:'Anonymous'}];
 assert.deepEqual(normalizeHiddenUsers(input),[
  {platform:'twitch',userId:'A',name:'Old'},
  {platform:'twitch',userId:'a',name:'Old'},
  {platform:'youtube',userId:'A',name:'Old'},
  {platform:'kick',userId:'',name:'Viewer'},
 ]);
 assert.deepEqual(normalizeHiddenUsers({}),[]);
 assert.deepEqual(normalizeHiddenUsers(null),[]);
 const many=normalizeHiddenUsers(Array.from({length:600},(_,i)=>({platform:'twitch',userId:String(i),name:'Viewer'})));
 assert.equal(many.length,500);assert.equal(many.at(-1).userId,'499');
});

test('hidden-user keys retain ID authority and platform isolation while normalizing fallback names',()=>{
 assert.equal(hiddenUserKey({platform:'twitch',userId:'A',name:'Old'}),hiddenUserKey({platform:'twitch',userId:'A',name:'New'}));
 assert.notEqual(hiddenUserKey({platform:'twitch',userId:'A'}),hiddenUserKey({platform:'twitch',userId:'a'}));
 assert.notEqual(hiddenUserKey({platform:'twitch',userId:'A'}),hiddenUserKey({platform:'youtube',userId:'A'}));
 assert.equal(hiddenUserKey({platform:'kick',name:' Viewer '}),hiddenUserKey({platform:'kick',name:'VIEWER'}));
 assert.notEqual(hiddenUserKey({platform:'kick',userId:'viewer'}),hiddenUserKey({platform:'kick',name:'viewer'}));
 assert.equal(hiddenUserKey(null),'');
});
