// Optional anonymous play counts through GoatCounter, without cookies. The
// Caddyfile fills in the site code from the server's GOATCOUNTER_CODE variable.
// Without one, or when the game is opened from disk, nothing is sent.
const counterCode = '{{env "GOATCOUNTER_CODE"}}';
if (/^[a-z0-9-]+$/i.test(counterCode)) {
  const script = document.createElement('script');
  script.async = true;
  script.dataset.goatcounter = 'https://' + counterCode + '.goatcounter.com/count';
  script.src = 'https://gc.zgo.at/count.js';
  document.head.append(script);
}
// Without no_session, a player's repeat rides would count only once.
function trackEvent(path) {
  window.goatcounter?.count?.({ path, title: path, event: true, no_session: true });
}
