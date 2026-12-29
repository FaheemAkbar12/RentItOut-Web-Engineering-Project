// Compact, local outline icons: no external icon font is required.
const icons = {
  arrow_back:'<path d="m12 19-7-7 7-7M5 12h14"/>',
  arrow_forward:'<path d="M5 12h14m-7-7 7 7-7 7"/>',
  dark_mode:'<path d="M20.8 15.4A9 9 0 0 1 8.6 3.2a9 9 0 1 0 12.2 12.2Z"/>',
  light_mode:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  travel_explore:'<circle cx="11" cy="11" r="8"/><path d="M3 11h16m-8-8c-3 3-3 13 0 16m0-16c3 3 3 10 1 14m5 0 4 4"/>',
  location_on:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  inventory_2:'<rect x="4" y="7" width="16" height="14" rx="2"/><rect x="3" y="3" width="18" height="4" rx="1"/><path d="M10 11h4"/>',
  group:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M16 5a3 3 0 0 1 0 6m2 2a5 5 0 0 1 3 5v2"/>',
  payments:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 10v4m12-4v4"/>',
  directions_car:'<path d="m5 11 2-5h10l2 5M5 11h14a2 2 0 0 1 2 2v5H3v-5a2 2 0 0 1 2-2ZM5 18v2m14-2v2M7 15h1m8 0h1"/>',
  explore:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  waving_hand:'<path d="m8 13-2-6a1.4 1.4 0 0 1 2.6-1l2.1 5.1-1.3-7a1.4 1.4 0 0 1 2.7-.5l1.4 7.2.3-5.8a1.4 1.4 0 0 1 2.8.1l-.3 7.3 1.2-3a1.4 1.4 0 0 1 2.6 1l-1.2 5.6a8 8 0 0 1-15 1l-1.8-3.7a1.7 1.7 0 0 1 2.9-1.7l2.2 2.1M3 5l1 2m16-2 1-2"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  visibility:'<path d="M2 12S5.5 6 12 6s10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.7"/>',
  visibility_off:'<path d="m3 3 18 18M10 6.2A12 12 0 0 1 12 6c6.5 0 10 6 10 6a14 14 0 0 1-3.5 3.7M6 7.8A15 15 0 0 0 2 12s3.5 6 10 6a12 12 0 0 0 3.1-.4"/>',
  person:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
  mark_email_read:'<path d="M13 19H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5M3 7l9 6 9-6m-6 11 2 2 5-5"/>',
  pin:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 9h.01m4 0h.01m4 0h.01M8 15h.01m4 0h.01m4 0h.01" stroke-width="3"/>',
  key:'<circle cx="8" cy="15" r="5"/><path d="m12 11 8-8m-2 2 3 3m-6 0 3 3"/>',
  lock_reset:'<path d="M4 13a8 8 0 1 1 2 5m-2-5V6m0 7h6"/><rect x="10" y="11" width="7" height="6" rx="1"/><path d="M11.5 11V9a2 2 0 0 1 4 0v2"/>',
  shield_lock:'<path d="m12 3 8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6l8-3Z"/><rect x="9" y="11" width="6" height="5" rx="1"/><path d="M10 11V9a2 2 0 0 1 4 0v2"/>',
  verified_user:'<path d="m12 3 8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  check_circle:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>'
};
export function setIcon(el,name){if(!el)return;el.dataset.icon=name;el.innerHTML=icons[name]?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>':name;}
export function initializeIcons(){document.querySelectorAll('.icon').forEach(el=>setIcon(el,el.textContent.trim()));}
