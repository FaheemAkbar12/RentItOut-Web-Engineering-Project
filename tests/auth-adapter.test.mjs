import test from 'node:test';
import assert from 'node:assert/strict';

// These tests stub the SDK boundary, never the production UI or credentials.
globalThis.location = new URL('http://localhost:8000/Login.html');
let profileRequest, activated, signedOut;
const clerk = {
  client:{},
  user:{id:'test_user'},
  session:{getToken:async()=> 'test-session-token'},
  setActive:async ({session})=>{activated=session;},
  signOut:async options=>{signedOut=options;},
};
globalThis.window = {rentItOutClerk:clerk,RENTITOUT_CONFIG:{profileUrl:'http://localhost:5000/api/v1/users/profile'}};
globalThis.fetch=async (url, options)=>{profileRequest={url:String(url),options};return {ok:true,json:async()=>({status:'success'})};};
const {activate,getClerk,syncProfile,dashboardUrl,signOut,describeError}=await import('../js/clerk-auth.js');
test('reuse existing real SDK client',async()=>assert.equal(await getClerk(),clerk));
test('only activate a completed Clerk attempt',async()=>{
  await assert.rejects(activate(clerk,{status:'needs_first_factor'}),/not complete/);
  await activate(clerk,{status:'complete',createdSessionId:'test_session'});
  assert.equal(activated,'test_session');
});
test('send session JWT to existing MongoDB profile endpoint',async()=>{
  await syncProfile(clerk);
  assert.equal(profileRequest.url,'http://localhost:5000/api/v1/users/profile');
  assert.equal(profileRequest.options.headers.Authorization,'Bearer test-session-token');
  assert.equal(profileRequest.options.method,'GET');
});
test('failed profile request blocks completion',async()=>{
  globalThis.fetch=async()=>({ok:false});
  await assert.rejects(syncProfile(clerk),/could not be synchronized/);
});
test('dashboard and logout navigation stay on application',async()=>{
  assert.equal(dashboardUrl(),'http://localhost:8000/userddash.html');
  await signOut();
  assert.equal(signedOut.redirectUrl,'http://localhost:8000/Login.html');
});
test('map incorrect credentials and connection errors',()=>{
  assert.match(describeError({errors:[{code:'form_password_incorrect'}]}),/incorrect/);
  assert.match(describeError(new TypeError('network')),/Connection interrupted/);
});
