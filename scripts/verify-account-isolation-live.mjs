import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const origin=process.env.V2_APP_ORIGIN || 'http://localhost:3000';
const mail=process.env.MAILPIT_URL || 'http://127.0.0.1:54324';
const db=process.env.LOCAL_DATABASE_URL;
const api=process.env.SUPABASE_URL;
const key=process.env.SUPABASE_PUBLISHABLE_KEY;
assert.ok(db && api && key, 'Missing disposable CI environment');
const password='TestAccountsOnly!2026';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function request(path,{method='GET',json,cookie,originHeader=origin}={}){
  const headers={};
  if(method!=='GET') headers.Origin=originHeader;
  if(cookie)headers.Cookie=cookie;
  if(json!==undefined)headers['Content-Type']='application/json';
  return fetch(new URL(path,origin),{method,headers,body:json===undefined?undefined:JSON.stringify(json),redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});
}
function expect(res,code,label){assert.equal(res.status,code,label+': HTTP '+res.status);console.log('PASS: '+label);}
async function emailHash(recipient){
  for(let i=0;i<30;i++){
    const url=new URL('/view/latest.html',mail);
    url.searchParams.set('query','to:'+recipient);
    const res=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(res.ok){const html=await res.text();if(html.includes('Confirm email')){
      const match=html.match(/token_hash=([a-f0-9]{32,128})/i);
      if(match)return match[1];
    }}
    await pause(500);
  }
  throw Error('Disposable confirmation email not found');
}
function cookies(res){
  const lines=res.headers.getSetCookie();
  const a=lines.find(c=>c.startsWith('real-love-access='));
  const b=lines.find(c=>c.startsWith('real-love-refresh='));
  assert.ok(a&&b,'Missing auth cookies');
  assert.ok([a,b].every(c=>/httponly/i.test(c)),'Non-HttpOnly auth cookie');
  return [a,b].map(c=>c.split(';')[0]).join('; ');
}
async function register(label){
  const email='v2-isolation-'+label+'-'+randomUUID()+'@example.test';
  expect(await request('/api/auth/register',{method:'POST',json:{email,password}}),202,label+' registered');
  const hash=await emailHash(email);
  const res=await fetch(new URL('/api/auth/confirm',origin),{
    method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({token_hash:hash,type:'email'}).toString(),redirect:'manual',signal:AbortSignal.timeout(15000),
  });
  expect(res,303,label+' verified email');
  const login=await request('/api/auth/login',{method:'POST',json:{email,password}});
  expect(login,200,label+' signed in');
  return {email,cookie:cookies(login)};
}
function fixture(file,vars={}){
  const args=['-X','-q','-v','ON_ERROR_STOP=1',db];
  for(const [k,v] of Object.entries(vars))args.push('-v',k+'='+v);
  args.push('-f',file);
  try{execFileSync('psql',args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:15000});}
  catch{throw Error('Disposable SQL fixture failed');}
}
async function own(member){const res=await request('/api/account/onboarding',{cookie:member.cookie});expect(res,200,'member reads own account');return res.json();}
async function main(){
  fixture('review/SEED_STEP5_API_TEST.sql');
  const a=await register('a');
  const b=await register('b');
  expect(await request('/api/account/onboarding'),401,'anonymous account access denied');
  expect(await request('/api/account/onboarding',{cookie:'real-love-access=invalid'}),401,'invalid access token denied');
  expect(await request('/api/account/catalog',{cookie:'real-love-access=invalid'}),401,'invalid token catalog denied');
  const firstProgress=await request('/api/account/progress',{cookie:a.cookie});
  expect(firstProgress,200,'User A reads own derived progress');
  assert.equal((await firstProgress.json()).current_step,'identity');
  const changed=await request('/api/account/progress',{
    method:'PATCH',cookie:a.cookie,json:{step:'interests'},
  });
  expect(changed,200,'User A updates own progress pointer');
  assert.equal((await changed.json()).current_step,'interests');
  const secondProgress=await request('/api/account/progress',{cookie:b.cookie});
  expect(secondProgress,200,'User B reads independent progress');
  assert.equal((await secondProgress.json()).current_step,'identity');
  expect(await request('/api/account/progress',{
    method:'PATCH',cookie:b.cookie,json:{step:'interests',user_id:'00000000-0000-4000-8000-000000000001'},
  }),400,'User B cannot choose another progress owner');
  const catalogResponse=await request('/api/account/catalog',{cookie:a.cookie});
  expect(catalogResponse,200,'catalog accessible to verified user');
  const c=await catalogResponse.json();
  const location=c.locations.find(v=>v.locality==='V2 API Test Locale');
  const slugs=new Set(['v2-api-reading','v2-api-music','v2-api-hiking']);
  const interests=c.interests.filter(v=>slugs.has(v.slug)).map(v=>v.id);
  const topic=c.topics.find(v=>v.slug==='v2-api-philosophy');
  assert.ok(location&&interests.length===3&&topic,'Missing temporary catalog fixtures');
  assert.ok(!JSON.stringify(c).includes('reference_latitude'),'Location reference leaked');
  for(const [member,name,dob] of [[a,'Verified Member A','2000-01-01'],[b,'Verified Member B','1999-03-11']]){
    const response=await request('/api/account/onboarding',{method:'PATCH',cookie:member.cookie,json:{
      display_name:name,date_of_birth:dob,location_id:location.id,interest_ids:interests,topic_ids:[topic.id],
    }});
    expect(response,200,name+' saved own private onboarding');
  }
  // Communication settings belong only to the signed-in account.
  const comm='/api/account/communication';
  const preference='Ask before offering advice.';
  const savePreferences=(json)=>request(comm,{method:'PUT',cookie:a.cookie,json});
  const preferencesOf=async member=>{
    const response=await request(comm,{cookie:member.cookie});
    expect(response,200,'owner reads communication choices');
    return response.json();
  };
  const none={choices:[],visibility:'private'};
  expect(await request(comm),401,'anonymous preferences denied');
  assert.deepEqual(await preferencesOf(a),none);
  expect(await savePreferences({choices:[preference]}),200,'optional communication saved');
  assert.deepEqual(await preferencesOf(a),{choices:[preference],visibility:'private'});
  assert.deepEqual(await preferencesOf(b),none);
  expect(await savePreferences({choices:[preference],visibility:'connections_only'}),200,'group audience updated');
  expect(await savePreferences({choices:[preference]}),200,'preserve existing audience');
  for (const invalid of [{choices:['unknown']},{choices:[preference,preference]},
      {choices:[],user_id:'00000000-0000-4000-8000-000000000001'},{choices:[],visibility:'public'}]){
    expect(await savePreferences(invalid),400,'invalid preferences rejected');
  }
  expect(await request(comm,{method:'PUT',json:{choices:[]},cookie:a.cookie,
    originHeader:'https://untrusted.invalid'}),403,'cross-origin preferences denied');
  assert.deepEqual(await preferencesOf(a),{choices:[preference],visibility:'connections_only'});
  expect(await savePreferences({choices:[]}),200,'clearing preferences removes the group');
  assert.deepEqual(await preferencesOf(a),none);

  // B4 optional perspectives: test real cookies and owner-only API isolation.
  for(const member of [a,b]){
    const start=await request('/api/account/perspectives',{cookie:member.cookie});
    expect(start,200,'verified member reads their own optional perspectives');
    assert.deepEqual(await start.json(),[]);
  }
  const threeItems=[
    {body:'a'.repeat(300)},
    {body:'Public candidate',visibility:'discover'},
    {body:'Connection candidate',visibility:'connections_only'},
  ];
  const savedPerspectives=await request('/api/account/perspectives',{
    method:'PUT',cookie:a.cookie,json:{items:threeItems},
  });
  expect(savedPerspectives,200,'three perspectives and 300 characters accepted');
  const perspectivesA=await savedPerspectives.json();
  assert.equal(perspectivesA.length,3);
  assert.equal(perspectivesA[0].visibility,'private');
  assert.equal(perspectivesA[0].body.length,300);
  assert.equal(perspectivesA[1].visibility,'discover');
  assert.equal(perspectivesA[2].visibility,'connections_only');
  const failureCases=[
    [{items:[...threeItems,{body:'Fourth'}]},'four perspectives rejected'],
    [{items:[{body:'x'.repeat(301)}]},'301 characters rejected'],
    [{items:[{body:'Unknown',visibility:'everyone'}]},'invalid visibility rejected'],
    [{items:[{body:'Forged',user_id:'00000000-0000-4000-8000-000000000001'}]},'forged owner rejected'],
  ];
  for(const [json,label] of failureCases){
    expect(await request('/api/account/perspectives',{method:'PUT',cookie:a.cookie,json}),400,label);
  }
  const afterInvalid=await request('/api/account/perspectives',{cookie:a.cookie});
  assert.deepEqual(await afterInvalid.json(),perspectivesA,'rejected replacement must be atomic');
  expect(await request('/api/account/perspectives',{
    method:'PUT',cookie:a.cookie,json:{items:[{body:'Cross origin'}]},
    originHeader:'https://untrusted.invalid',
  }),403,'cross-origin perspective write rejected');
  const bPerspective=await request('/api/account/perspectives',{cookie:b.cookie});
  expect(bPerspective,200,'User B can read own optional records');
  assert.deepEqual(await bPerspective.json(),[],'User B cannot read User A perspectives');
  expect(await request('/api/account/perspectives',{
    method:'PUT',cookie:b.cookie,json:{items:[{body:'Only B'}]},
  }),200,'User B writes only own perspectives');
  assert.equal((await (await request('/api/account/perspectives',{cookie:a.cookie})).json()).length,3);
  console.log('PASS: B4 private defaults, 3x300 limits, atomicity and real two-user isolation');

  const stateA=await own(a),stateB=await own(b);
  assert.equal(stateA.date_of_birth,'2000-01-01');
  assert.equal(stateB.date_of_birth,'1999-03-11');
  assert.equal(stateA.display_name,'Verified Member A');
  assert.equal(stateB.display_name,'Verified Member B');
  console.log('PASS: independent real members see distinct private DOB and profiles');
  expect(await request('/api/account/onboarding',{method:'PATCH',cookie:b.cookie,json:{
    user_id:'00000000-0000-4000-8000-000000000001',display_name:'Forged Owner',
  }}),400,'forged account ID rejected');
  expect(await request('/api/account/onboarding',{method:'PATCH',cookie:b.cookie,
    json:{display_name:'Cross origin'},originHeader:'https://untrusted.invalid'}),403,'cross-origin write denied');
  assert.equal((await own(a)).display_name,'Verified Member A');
  const activation=await request('/api/account/activate',{method:'POST',cookie:a.cookie});
  expect(activation,200,'eligible Member A activated');
  assert.equal((await activation.json()).status,'active');
  expect(await request('/api/account/progress',{
    method:'PATCH',cookie:a.cookie,json:{step:'identity'},
  }),403,'active member cannot rewrite onboarding step');
  for(const status of ['restricted','suspended','banned']){
    fixture('review/SET_STEP5_TEST_ACCOUNT_STATUS.sql',{status,email:b.email});
    for(const [method,path] of [['GET','/api/account/onboarding'],['GET','/api/account/catalog'],
      ['PATCH','/api/account/onboarding'],['POST','/api/account/activate'],
      ['GET','/api/account/progress'],['PATCH','/api/account/progress'],
      ['GET','/api/account/perspectives'],['PUT','/api/account/perspectives'],['GET',comm],['PUT',comm]]){
      const res=await request(path,{method,cookie:b.cookie,
        ...(method==='PATCH'?{json:path.endsWith('/progress')?{step:'identity'}:{display_name:'Forbidden'}}:
          method==='PUT'?{json:path===comm?{choices:[preference]}:{items:[{body:'Forbidden'}]}}:{})});
      expect(res,403,status+' account denied '+method+' '+path);
    }
    assert.equal((await own(a)).display_name,'Verified Member A');
  }
  const token=a.cookie.split('; ').find(c=>c.startsWith('real-love-access=')).split('=')[1];
  const direct=await fetch(new URL('/rest/v1/profile_private?select=*',api),{
    headers:{apikey:key,Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(10000),
  });
  assert.ok([401,403,404].includes(direct.status),'Private schema unexpectedly exposed');
  console.log('PASS: genuine two-user isolation, restricted statuses, and private schema boundary');
}
try{await main();}catch(e){console.error('FAIL: two-user authorization: '+(e instanceof Error?e.message:'unknown'));process.exitCode=1;}
