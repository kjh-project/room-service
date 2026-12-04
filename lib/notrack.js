// "내 방문은 세지 않기" (2026-12-04)
// Cloudflare Pages가 페이지 끝에 자동으로 넣는 Web Analytics 스크립트(static.cloudflareinsights.com/beacon.min.js)를
// 이 브라우저에 표시(localStorage)가 있을 때만 막는다. 운영자가 /me/ 에서 켜고 끔.
export const NOTRACK_KEY = 'jachwidongne.notrack';

// <head>에서 가장 먼저 실행되는 짧은 스크립트 (React보다 먼저 돌아야 해서 문자열로 넣음)
export const NOTRACK_SCRIPT = `try{if(localStorage.getItem('${NOTRACK_KEY}')==='1'){
var R=/cloudflareinsights|cdn-cgi\\/rum/;
var kill=function(n){if(n&&n.tagName==='SCRIPT'&&R.test(n.src||'')){n.type='javascript/blocked';if(n.parentNode)n.parentNode.removeChild(n);}};
new MutationObserver(function(ms){for(var i=0;i<ms.length;i++){var a=ms[i].addedNodes;for(var j=0;j<a.length;j++)kill(a[j]);}}).observe(document.documentElement,{childList:true,subtree:true});
if(navigator.sendBeacon){var sb=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=function(u,d){return R.test(String(u))?true:sb(u,d);};}
if(window.fetch){var f=window.fetch;window.fetch=function(u,o){var s=String(u&&u.url||u);return R.test(s)?Promise.resolve(new Response(null,{status:204})):f.apply(this,arguments);};}
}}catch(e){}`;
