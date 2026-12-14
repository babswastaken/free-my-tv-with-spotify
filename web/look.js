/* Your own look, from config.properties (tools/webapp.py checks the values): the focus ring's color, and the home
   screen's background as a color, a gradient or a photo packed into the app. ES5, as the rest of web/. */
(function () {
  var c = window.CONFIG || {};
  var hex = /^#[0-9A-Fa-f]{6}$/;
  var css = '';

  if (hex.test(c.focusColor || '')) {
    css += '.tab::before, .round::before, .card .img::before, .tile::before, .key::before, .cell .face::before ' +
      '{ border-color: ' + c.focusColor + '; }\n';
  }

  var kind = '';
  if (c.background === 'photo' && c.backgroundPhoto) {
    kind = 'bg-photo';
    css += '#sky { background-image: url("' + c.backgroundPhoto + '"); background-size: cover; background-position: center; }\n';
  } else if (c.background === 'color' && c.backgroundColors && c.backgroundColors.length) {
    var colors = [];
    for (var i = 0; i < c.backgroundColors.length && i < 2; i++) if (hex.test(c.backgroundColors[i])) colors.push(c.backgroundColors[i]);
    if (colors.length === 1) {
      kind = 'bg-color';
      css += '#sky { background: ' + colors[0] + '; }\n';
    } else if (colors.length === 2) {
      kind = 'bg-color';
      css += '#sky { background: ' + colors[0] + '; ' +
        'background: -webkit-linear-gradient(top, ' + colors[0] + ', ' + colors[1] + '); ' +
        'background: linear-gradient(' + colors[0] + ', ' + colors[1] + '); }\n';
    }
  }
  if (kind) document.documentElement.className += ' custom-bg ' + kind;
  // Keep the moves animated on TVs tv.js puts in `lite` (1 to 1.5 GB), with `flat`'s compositor layers to help them.
  if (c.animate) document.documentElement.className += ' animate flat';

  if (css) {
    var style = document.createElement('style');
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);
  }
})();
