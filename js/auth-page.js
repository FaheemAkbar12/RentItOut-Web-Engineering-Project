import {setIcon,initializeIcons} from './auth-icons.js';
import {config,getClerk,activate,syncProfile,dashboardUrl,loginUrl,describeError,signOut} from './clerk-auth.js';
const $ = (s,root=document) => root.querySelector(s);
const $$ = (s,root=document) => [...root.querySelectorAll(s)];
initializeIcons();
const card = $('#authCard');
const notice = $('#authNotice');
const views = $$('[data-view]');
const params = new URLSearchParams(location.search);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let mode = card.dataset.mode;
let view = mode;
let busy = false;
let clerk;
let factor;
let verificationEmail = '';
let resetEmail = '';
let redirectTimer;
let transitionId = 0;

function showNotice(message,kind='error') {
  notice.textContent = message;
  notice.dataset.kind = kind;
  notice.hidden = !message;
}
function clearNotice(){showNotice('');}
function renderView(next,{focus=true,preserveNotice=false}={}) {
  view = next;
  if (!preserveNotice) clearNotice();
  views.forEach(el => {el.hidden = el.dataset.view !== next;el.classList.remove('leaving');});
  if (focus) $('[data-view="'+next+'"] h1')?.focus({preventScroll:true});
}
function updateHero(){
  card.dataset.mode=mode;
  $('.login-content').setAttribute('aria-hidden',String(mode!=='login'));
  $('.signup-content').setAttribute('aria-hidden',String(mode!=='signup'));
}
async function switchMode(next,historyMode='push') {
  if (busy || !['login','signup'].includes(next)) return;
  if (mode===next && view===next) return;
  const serial=++transitionId;
  const old=$('[data-view="'+view+'"]');
  card.classList.add('is-switching');
  old.classList.add('leaving');
  mode=next;
  updateHero();
  clearNotice();
  if (historyMode==='push' && location.protocol!=='file:') history.pushState({mode},'',next==='signup'?'signup.html':'Login.html');
  document.title=(next==='signup'?'Sign up':'Sign in')+' | RentItOut';
  if (!reduceMotion) await new Promise(r=>setTimeout(r,130));
  if (serial!==transitionId) return;
  // Clear sensitive values when leaving an authentication flow.
  $$('input[type=password], input[data-password-visible]').forEach(input=>{input.value='';input.type='password';input.removeAttribute('data-password-visible');const btn=input.parentElement.querySelector('.visibility');if(btn){btn.setAttribute('aria-pressed','false');btn.setAttribute('aria-label','Show password');setIcon(btn.querySelector('.icon'),'visibility');}});
  $$('input[name=confirm]').forEach(input=>input.setCustomValidity(''));
  updateStrength();
  renderView(next);
  setTimeout(()=>{if(serial===transitionId)card.classList.remove('is-switching');},reduceMotion?0:740);
}
function go(next){
  if(busy)return;
  if(next==='forgot') $('#forgotEmail').value=$('#loginEmail').value;
  if(next==='login'||next==='signup') {
    if(mode!==next){switchMode(next);return;}
  }
  renderView(next);
}
$$('[data-switch]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();switchMode(a.dataset.switch);}));
$$('[data-go]').forEach(a=>a.addEventListener('click',()=>go(a.dataset.go)));
window.addEventListener('popstate',()=>{const next=location.pathname.toLowerCase().endsWith('signup.html')?'signup':'login';switchMode(next,'none');});
try{history.replaceState({mode},'');}catch{}
updateHero();
renderView(mode,{focus:false});

// Keep the site's existing theme storage key, without modifying credentials or auth state.
const themeToggle=$('#themeToggle');
function refreshTheme(){
  const dark=document.documentElement.classList.contains('dark');
  themeToggle.setAttribute('aria-label','Switch to '+(dark?'light':'dark')+' mode');
  setIcon($('.icon',themeToggle),dark?'light_mode':'dark_mode');
  document.querySelector('meta[name=theme-color]').content=dark?'#101D22':'#F6F8F8';
}
themeToggle.addEventListener('click',()=>{
  const dark=document.documentElement.classList.toggle('dark');
  try{localStorage.setItem('theme',dark?'dark':'light');}catch{}
  refreshTheme();
  window.dispatchEvent(new CustomEvent('themeChanged',{detail:{theme:dark?'dark':'light'}}));
});
refreshTheme();
for(const key of ['terms','privacy']) {
  const target=config[key];
  if(target){try{const url=new URL(target,location.href);if(['http:','https:'].includes(url.protocol))$$('[data-policy="'+key+'"]').forEach(a=>{a.href=url.href;if(url.origin!==location.origin){a.target='_blank';a.rel='noopener noreferrer';}});}catch{}}
}
if(!config.collectName){$('#nameField').hidden=true;$('#signupName').required=false;$('#signupName').disabled=true;}
function requirePolicies(){
  if(!$('[data-policy=terms]').hasAttribute('href')||!$('[data-policy=privacy]').hasAttribute('href')) throw new Error('Before account creation, connect the existing Terms & Conditions and Privacy Policy URLs.');
  if(!$('#acceptTerms').checked) throw new Error('Please review and accept the Terms & Conditions and Privacy Policy.');
}
$$('.visibility').forEach(button=>button.addEventListener('click',()=>{
  const input=button.parentElement.querySelector('input');
  const visible=input.type==='password';
  input.type=visible?'text':'password';
  input.toggleAttribute('data-password-visible',visible);
  button.setAttribute('aria-pressed',String(visible));
  button.setAttribute('aria-label',visible?'Hide password':'Show password');
  setIcon($('.icon',button),visible?'visibility_off':'visibility');
  input.focus();
}));
function updateStrength(){
  const value=$('#signupPassword').value;
  const variety=[/[a-z]/.test(value),/[A-Z]/.test(value),/\d/.test(value),/[^a-zA-Z\d]/.test(value)].filter(Boolean).length;
  const score=value.length<8?(value.length?1:0):Math.min(4,2+(value.length>=12?1:0)+(variety>=3?1:0));
  $$('.strength-bars i').forEach((bar,i)=>bar.classList.toggle('active',i<score));
  $('#strength > span').textContent=['At least 8 characters','Too short','Fair password','Good password','Strong password'][score];
}
$('#signupPassword').addEventListener('input',updateStrength);
for(const [password,confirmation] of [['signupPassword','signupConfirm'],['resetPassword','resetConfirm']]){
  const pw=$('#'+password),confirm=$('#'+confirmation);
  function validate(){confirm.setCustomValidity(confirm.value && confirm.value!==pw.value?'Passwords do not match.':'');}
  pw.addEventListener('input',validate);confirm.addEventListener('input',validate);
}
$$('input[autocomplete=one-time-code]').forEach(el=>el.addEventListener('input',()=>{if(el.id!=='factorCode'||factor?.strategy!=='backup_code')el.value=el.value.replace(/[^0-9]/g,'');}));
function showFieldError(input,message){
  if(!input)return;
  input.setAttribute('aria-invalid','true');
  const field=input.closest('.field');
  if(!field)return;
  field.classList.add('has-error');
  let error=field.nextElementSibling;
  if(!error?.classList.contains('field-message')){error=document.createElement('p');error.className='field-message';error.id=input.id+'Error';error.setAttribute('role','alert');field.after(error);}
  input.setAttribute('aria-describedby',error.id);
  error.textContent=message;
}
function clearFieldError(input){
  input.removeAttribute('aria-invalid');input.removeAttribute('aria-describedby');
  const field=input.closest('.field');
  field?.classList.remove('has-error');
  if(field?.nextElementSibling?.classList.contains('field-message'))field.nextElementSibling.remove();
}
$$('input').forEach(input=>{
  input.addEventListener('invalid',()=>showFieldError(input,input.validationMessage));
  input.addEventListener('input',()=>{clearFieldError(input);if(!busy)clearNotice();});
});
function lockControls(locked,trigger){
  busy=locked;card.setAttribute('aria-busy',String(locked));
  $$('form button, [data-google], [data-go], #resendCode, form input').forEach(el=>{
    if(locked){if(!el.disabled){el.dataset.busyDisabled='true';el.disabled=true;}}
    else if(el.dataset.busyDisabled){el.disabled=false;delete el.dataset.busyDisabled;}
  });
  if(trigger){
    if(locked){trigger.dataset.originalHtml=trigger.innerHTML;trigger.innerHTML='<span class="spinner" aria-hidden="true"></span> Please wait…';}
    else if(trigger.dataset.originalHtml){trigger.innerHTML=trigger.dataset.originalHtml;delete trigger.dataset.originalHtml;}
  }
}
async function action(trigger,fn){
  if(busy)return;
  clearNotice();lockControls(true,trigger);
  try{clerk=await getClerk();await fn();}
  catch(error){showNotice(describeError(error));}
  finally{lockControls(false,trigger);}
}
function onSubmit(id,handler){
  const form=$('#'+id);
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    action(event.submitter||$('button[type=submit]',form),()=>handler(data));
  });
}
async function finishSession(){
  renderView('loading');
  try{
    if(clerk.session?.currentTask)throw new Error('Complete your account security setup in Clerk before continuing.');
    await syncProfile(clerk);
    const success=$('[data-view=success]');
    $('h1',success).textContent="You're all set!";
    $('header p',success).textContent="You're signed in securely. Your next adventure awaits.";
    $('.status-actions',success)?.remove();
    $('#dashboardLink').hidden=false;
    $('#dashboardLink').href=dashboardUrl();
    renderView('success');
    redirectTimer=setTimeout(()=>location.replace(dashboardUrl()),1700);
  }catch(error){
    renderView('success',{preserveNotice:true});
    const success=$('[data-view=success]');
    $('h1',success).textContent='Signed in securely';
    $('header p',success).textContent='Your Clerk session is active. We need to synchronize your marketplace profile before continuing.';
    $('#dashboardLink').hidden=true;
    showNotice(describeError(error));
    let controls=$('.status-actions',success);
    if(!controls){
      controls=document.createElement('div');controls.className='status-actions';
      controls.innerHTML='<button type="button" class="button primary" id="retrySync">Retry profile sync</button><button type="button" class="link" id="logoutSync">Sign out</button>';
      success.append(controls);
      $('#retrySync').addEventListener('click',()=>action($('#retrySync'),finishSession));
      $('#logoutSync').addEventListener('click',()=>action($('#logoutSync'),signOut));
    }
  }
}
async function complete(result){await activate(clerk,result);await finishSession();}
async function handleSignIn(result){
  if(result.status==='complete'){await complete(result);return;}
  if(result.status==='needs_second_factor'){
    const available=result.supportedSecondFactors||[];
    factor=available.find(f=>f.strategy==='totp')||available.find(f=>f.strategy==='phone_code')||available.find(f=>f.strategy==='email_code')||available.find(f=>f.strategy==='backup_code');
    if(!factor)throw new Error('This account needs an additional verification method. Please use the existing Clerk account portal.');
    if(factor.strategy==='phone_code')await clerk.client.signIn.prepareSecondFactor({strategy:'phone_code',phoneNumberId:factor.phoneNumberId});
    if(factor.strategy==='email_code')await clerk.client.signIn.prepareSecondFactor({strategy:'email_code',emailAddressId:factor.emailAddressId});
    $('#factorCode').inputMode=factor.strategy==='backup_code'?'text':'numeric';
    $('#factorHint').textContent=factor.strategy==='totp'?'Enter the code from your authenticator app.':factor.strategy==='backup_code'?'Enter a recovery code.':'Enter the security code we sent you.';
    renderView('factor');return;
  }
  if(result.status==='needs_new_password'){
    $('#forgotEmail').value=$('#loginEmail').value;renderView('forgot');showNotice('Please reset your password to continue.','info');return;
  }
  throw new Error('Additional sign-in verification is required. Please complete it through the existing Clerk account portal.');
}
onSubmit('loginForm',async data=>{
  const result=await clerk.client.signIn.create({identifier:data.email.trim(),password:data.password});
  $('#loginPassword').value='';
  await handleSignIn(result);
});
onSubmit('signupForm',async data=>{
  requirePolicies();
  if(data.password!==data.confirm)throw new Error('Passwords do not match.');
  const create={emailAddress:data.email.trim(),password:data.password};
  if(config.collectName){
    const names=data.name.trim().split(/\s+/);if(!names[0])throw new Error('Please enter your full name.');
    create.firstName=names.shift();if(names.length)create.lastName=names.join(' ');
  }
  const result=await clerk.client.signUp.create(create);
  $('#signupPassword').value='';$('#signupConfirm').value='';updateStrength();
  if(result.status==='complete'){await complete(result);return;}
  if(result.unverifiedFields?.includes('email_address')){
    await clerk.client.signUp.prepareEmailAddressVerification({strategy:'email_code'});
    verificationEmail=data.email.trim();$('#verifyEmail').textContent=verificationEmail;
    renderView('verify');return;
  }
  throw new Error('Clerk requires additional sign-up information. Check the authentication configuration.');
});
onSubmit('verifyForm',async data=>{
  const result=await clerk.client.signUp.attemptEmailAddressVerification({code:data.code});
  if(result.status!=='complete')throw new Error('Email verification is not complete. Check the code and account requirements.');
  await complete(result);
});
$('#resendCode').addEventListener('click',()=>action($('#resendCode'),async()=>{
  await clerk.client.signUp.prepareEmailAddressVerification({strategy:'email_code'});
  showNotice('A new verification code has been sent.','info');
}));
onSubmit('forgotForm',async data=>{
  resetEmail=data.email.trim();
  await clerk.client.signIn.create({strategy:'reset_password_email_code',identifier:resetEmail});
  renderView('reset');
});
onSubmit('resetForm',async data=>{
  if(data.password!==data.confirm)throw new Error('Passwords do not match.');
  const result=await clerk.client.signIn.attemptFirstFactor({strategy:'reset_password_email_code',code:data.code,password:data.password});
  $('#resetPassword').value='';$('#resetConfirm').value='';
  await handleSignIn(result);
});
onSubmit('factorForm',async data=>{
  if(!factor)throw new Error('Start sign in again to request a security code.');
  const result=await clerk.client.signIn.attemptSecondFactor({strategy:factor.strategy,code:data.code});
  await handleSignIn(result);
});
$$('[data-google]').forEach(button=>button.addEventListener('click',()=>{
  const previous=mode;
  action(button,async()=>{
    if(mode==='signup')requirePolicies();
    renderView('loading');
    $('#cancelLoading').hidden=false;
    try{
      const flow=mode==='signup'?clerk.client.signUp:clerk.client.signIn;
      await flow.authenticateWithRedirect({strategy:'oauth_google',redirectUrl:loginUrl('?oauth_callback=1'),redirectUrlComplete:loginUrl('?auth_complete=1')});
    }catch(error){renderView(previous);throw error;}finally{$('#cancelLoading').hidden=true;}
  });
}));
async function initialize(){
  if(params.has('oauth_callback')||params.has('auth_complete')){
    renderView('loading',{focus:false});
    try{
      clerk=await getClerk();
      if(params.has('oauth_callback')){
        await clerk.handleRedirectCallback({signInUrl:loginUrl(),signUpUrl:new URL('signup.html',location.href).href,signInForceRedirectUrl:loginUrl('?auth_complete=1'),signUpForceRedirectUrl:loginUrl('?auth_complete=1')});
      }
      if(clerk.session&&clerk.user){await finishSession();}
      else {renderView('login');showNotice('Google sign-in did not complete. Please try again or finish any required steps in the Clerk account portal.');}
    }catch(error){renderView('login');showNotice(describeError(error));}
  }else if(config.publishableKey||window.Clerk||window.rentItOutClerk){
    // Resume only a real Clerk session, not a locally stored flag.
    try{clerk=await getClerk();if(clerk.session&&clerk.user)await finishSession();}
    catch(error){showNotice(describeError(error));}
  }
}
initialize();
window.addEventListener('pagehide',()=>clearTimeout(redirectTimer));
