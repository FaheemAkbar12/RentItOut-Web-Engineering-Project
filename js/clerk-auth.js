// Shared Clerk adapter. Only public browser configuration belongs here.
const env = import.meta.env || {};
const publicConfig = window.RENTITOUT_CONFIG || {};
const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
export const config = {
  publishableKey: env.VITE_CLERK_PUBLISHABLE_KEY || publicConfig.clerkPublishableKey || '',
  apiUrl: env.VITE_API_URL || publicConfig.apiUrl || (local ? 'http://localhost:5000' : ''),
  profileUrl: env.VITE_USER_PROFILE_URL || publicConfig.profileUrl || '',
  dashboard: publicConfig.dashboardUrl || 'userddash.html',
  terms: env.VITE_TERMS_URL || publicConfig.termsUrl || '',
  privacy: env.VITE_PRIVACY_URL || publicConfig.privacyUrl || '',
  collectName: String(env.VITE_CLERK_COLLECT_NAME ?? publicConfig.collectName ?? 'true') !== 'false',
};
let initialization;
function frontendDomain(key) {
  if (!/^pk_(test|live)_[A-Za-z0-9_+/=-]+$/.test(key)) throw new Error('Clerk publishable key is not configured.');
  const domain = atob(key.split('_').slice(2).join('_').replace(/-/g,'+').replace(/_/g,'/')).replace(/\$$/, '');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) throw new Error('Clerk publishable key has an invalid frontend API domain.');
  return domain;
}
function loadScript(src, key) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => {script.remove();reject(new Error('Authentication could not load. Check your connection and try again.'));}, 15000);
    script.src = src;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.clerkPublishableKey = key;
    script.onload = () => {clearTimeout(timer);resolve();};
    script.onerror = () => {clearTimeout(timer);script.remove();reject(new Error('Authentication could not load. Check your connection and try again.'));};
    document.head.append(script);
  });
}
export function getClerk() {
  if (!initialization) initialization = (async () => {
    // Reuse the application's existing initialized Clerk client whenever available.
    const existing = window.rentItOutClerk || window.Clerk;
    if (existing?.client && existing?.setActive) return existing;
    if (!existing) {
      if (!config.publishableKey) throw new Error('Authentication is not configured in this preview. Connect the existing Clerk publishable key to enable sign in.');
      const domain = frontendDomain(config.publishableKey);
      // Core 2 API is compatible with the legacy vanilla JS custom flows.
      await loadScript('https://' + domain + '/npm/@clerk/clerk-js@5/dist/clerk.browser.js', config.publishableKey);
    }
    const clerk = window.rentItOutClerk || window.Clerk;
    if (!clerk?.load) throw new Error('Clerk could not initialize. Please try again.');
    await clerk.load();
    if (!clerk.client) throw new Error('Authentication is temporarily unavailable.');
    window.rentItOutClerk = clerk;
    return clerk;
  })().catch(error => {initialization = undefined;throw error;});
  return initialization;
}
export function dashboardUrl() {
  const target = new URL(config.dashboard, location.href);
  if (target.origin !== location.origin) throw new Error('Dashboard destination must be on RentItOut.');
  return target.href;
}
export function loginUrl(search = '') {return new URL('Login.html' + search, location.href).href;}
export async function activate(clerk, result) {
  if (result?.status !== 'complete' || !result.createdSessionId) throw new Error('Authentication is not complete.');
  await clerk.setActive({session:result.createdSessionId});
  if (!clerk.session || !clerk.user) throw new Error('No active session was returned.');
  if (clerk.session.currentTask) throw new Error('Please complete your account security setup in Clerk before continuing.');
}
export async function syncProfile(clerk) {
  if (!clerk.session || !clerk.user) throw new Error('Please sign in again.');
  // If the current application provides the existing sync hook, retain it.
  if (typeof window.RENTITOUT_CONFIG?.syncUser === 'function') {
    await window.RENTITOUT_CONFIG.syncUser(clerk);
    return;
  }
  const token = await clerk.session.getToken();
  if (!token) throw new Error('Your session could not be verified.');
  let profileUrl = config.profileUrl;
  if (!profileUrl) {
    const base = config.apiUrl.replace(/\/+$/, '');
    if (!base) throw new Error('The existing RentItOut profile endpoint has not been configured.');
    profileUrl = /\/api\/v\d+$/.test(base) ? base + '/users/profile' :
      /\/api$/.test(base) ? base + '/v1/users/profile' : base + '/api/v1/users/profile';
  }
  const url = new URL(profileUrl, location.origin);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('The user profile endpoint must use HTTPS.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:controller.signal});
    if (!response.ok) throw new Error('Your account is signed in, but your RentItOut profile could not be synchronized. Please retry.');
    const data = await response.json();
    if (data.status === 'error') throw new Error('Your RentItOut profile could not be synchronized. Please retry.');
  } finally {clearTimeout(timer);}
}
export async function signOut() {
  const clerk = await getClerk();
  await clerk.signOut({redirectUrl:loginUrl()});
}
export function describeError(error) {
  const issue = error?.errors?.[0];
  const code = issue?.code || '';
  if (['form_password_incorrect','form_identifier_not_found','form_password_pwned','form_identifier_exists'].includes(code)) {
    return ({form_password_incorrect:'The email or password is incorrect. Please try again.',
      form_identifier_not_found:'We could not verify those credentials. Check your email and try again.',
      form_password_pwned:'Choose a different password. This password has appeared in a data breach.',
      form_identifier_exists:'An account may already exist for this email. Try signing in or resetting your password.'})[code];
  }
  if (error?.name === 'AbortError' || error?.name === 'TypeError') return 'Connection interrupted. Check your network and try again.';
  return issue?.longMessage || issue?.message || error?.message || 'Something went wrong. Please try again.';
}
