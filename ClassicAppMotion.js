// Classic App Motion — experimental Cyanide QuickLoader tweak.
// Attempts to tune existing app-transition springs. These are proposed values,
// not extracted iOS 18 constants. No hooks or fixed memory offsets.
// Reboot to undo. See README.txt before use.
(function () {
  'use strict';
  var tag = '[ClassicAppMotion] ';
  function say(s) { log(tag + s); }
  function live(p) { return p && !/^0(?:x0+)?$/i.test(String(p)); }
  function has(p, s) { return live(p) && !!r_responds(p, s); }
  function get(p, s) { return has(p, s) ? r_msg2_main(p, s) : '0'; }
  if (typeof r_msg2_main !== 'function' || typeof r_responds !== 'function') {
    throw new Error('This Cyanide version lacks the required QuickLoader bridge.');
  }
  var controller = get(r_class('SBPrototypeController'), 'sharedInstance');
  var root = get(controller, 'rootSettings');
  if (!live(root)) throw new Error('SpringBoard root settings unavailable. Nothing changed.');
  // Only follow named app-transition branches. Never modify unrelated springs.
  var paths = [
    ['appTransitionSettings'],
    ['appTransitionSettings', 'animationSettings'],
    ['appTransitionSettings', 'springSettings'],
    ['appTransitionSettings', 'zoomSettings'],
    ['homeScreenSettings', 'appTransitionSettings'],
    ['homeScreenSettings', 'zoomSettings'],
    ['zoomSettings'],
    ['zoomSettings', 'springSettings']
  ];
  var targets = [], seen = {};
  paths.forEach(function (path) {
    var p = root;
    path.forEach(function (s) { p = get(p, s); });
    var id = String(p);
    if (live(p) && !seen[id]) { seen[id] = true; targets.push({p:p, name:path.join('.')}); }
  });
  if (!targets.length) throw new Error('No supported app-transition settings found. Nothing changed.');
  var changed = 0;
  function tune(p, name, key, value) {
    var setter = 'set' + key.charAt(0).toUpperCase() + key.slice(1) + ':';
    if (!has(p, key) || !has(p, setter) || !has(p, 'setValue:forKey:')) return;
    var k = r_nsstr(key);
    // KVC boxes numeric scalars so the integer-only bridge never passes a float
    // to an ARM64 floating-point argument register incorrectly.
    var before = r_msg2_main(p, 'valueForKey:', k);
    if (!has(before, 'doubleValue')) { say(name + '.' + key + ' skipped (not numeric)'); return; }
    r_msg2_main(before, 'retain');
    var number = r_msg2_main(r_class('NSDecimalNumber'), 'decimalNumberWithString:', r_nsstr(String(value)));
    if (!live(number)) { r_msg2_main(before, 'release'); throw new Error('Number creation failed'); }
    r_msg2_main(p, 'setValue:forKey:', number, k);
    var after = r_msg2_main(p, 'valueForKey:', k);
    if (!live(r_msg2_main(number, 'isEqualToNumber:', after))) {
      r_msg2_main(p, 'setValue:forKey:', before, k);
      say(name + '.' + key + ' rejected, original restored');
    } else { changed++; say(name + '.' + key + ' = ' + value); }
    r_msg2_main(before, 'release');
  }
  targets.forEach(function (t) {
    // Damping ratio near critical damping reduces overshoot.
    tune(t.p, t.name, 'dampingRatio', 0.95);
    tune(t.p, t.name, 'response', 0.42);
  });
  if (!changed) throw new Error('Settings were found, but no compatible damping/response controls exist. Nothing changed.');
  say(changed + ' settings verified. Test opening and closing an app. Reboot to undo.');
}());
