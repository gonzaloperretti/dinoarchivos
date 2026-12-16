/* Buscador local de DinoArchivos.
 * Reemplaza la búsqueda de Google Sites (que ya no existe) por una búsqueda
 * en el navegador sobre buscador/indice.json. */
(function () {
  'use strict';

  var script = document.currentScript;
  var root = new URL('../', script.src).href;
  var resultsUrl = root + 'buscar.htm';

  function normalize(s) {
    return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function goToResults(q) {
    q = (q || '').trim();
    if (!q) return;
    window.location.href = resultsUrl + '?q=' + encodeURIComponent(q);
  }

  function wireSearchBox() {
    var form = document.getElementById('sites-searchbox-form');
    var input = document.getElementById('jot-ui-searchInput');
    var button = document.getElementById('sites-searchbox-search-button');
    if (!form || !input) return;

    form.setAttribute('action', resultsUrl);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      e.stopImmediatePropagation();
      goToResults(input.value);
    }, true);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        goToResults(input.value);
      }
    }, true);
    if (button) {
      var onActivate = function (e) {
        if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        goToResults(input.value);
      };
      button.addEventListener('click', onActivate, true);
      button.addEventListener('keydown', onActivate, true);
    }
  }

  // Busca la posición del primer término en el texto original para armar el fragmento.
  function snippet(text, normText, terms) {
    var pos = -1;
    for (var i = 0; i < terms.length; i++) {
      var p = normText.indexOf(terms[i]);
      if (p !== -1 && (pos === -1 || p < pos)) pos = p;
    }
    if (pos === -1) pos = 0;
    var start = Math.max(0, pos - 80);
    var end = Math.min(text.length, pos + 200);
    if (start > 0) {
      var sp = text.indexOf(' ', start);
      if (sp !== -1 && sp < pos) start = sp + 1;
    }
    var piece = text.slice(start, end);
    var normPiece = normText.slice(start, end);
    // Resaltar los términos usando las posiciones del texto normalizado
    // (normalize() sin acentos conserva la longitud de los caracteres en español).
    var marks = [];
    terms.forEach(function (t) {
      var from = 0, p;
      while ((p = normPiece.indexOf(t, from)) !== -1) {
        marks.push([p, p + t.length]);
        from = p + t.length;
      }
    });
    marks.sort(function (a, b) { return a[0] - b[0]; });
    var html = '', last = 0;
    marks.forEach(function (m) {
      if (m[0] < last) return;
      html += escapeHtml(piece.slice(last, m[0])) + '<b>' + escapeHtml(piece.slice(m[0], m[1])) + '</b>';
      last = m[1];
    });
    html += escapeHtml(piece.slice(last));
    return (start > 0 ? '… ' : '') + html + (end < text.length ? ' …' : '');
  }

  function countOccurrences(haystack, needle) {
    var n = 0, from = 0, p;
    while ((p = haystack.indexOf(needle, from)) !== -1) { n++; from = p + needle.length; }
    return n;
  }

  function renderResults(container) {
    var params = new URLSearchParams(window.location.search);
    var q = (params.get('q') || '').trim();
    var input = document.getElementById('jot-ui-searchInput');
    if (input) input.value = q;

    if (!q) {
      container.innerHTML = '<p>Escribe algo en el cuadro «Buscar en este sitio».</p>';
      return;
    }

    var terms = normalize(q).split(/\s+/).filter(Boolean);
    container.innerHTML = '<p>Buscando…</p>';

    fetch(root + 'buscador/indice.json')
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (pages) {
        var results = [];
        pages.forEach(function (pg) {
          var nt = normalize(pg.t + ' ' + pg.s);
          var nx = normalize(pg.x);
          var score = 0;
          for (var i = 0; i < terms.length; i++) {
            var inTitle = countOccurrences(nt, terms[i]);
            var inText = countOccurrences(nx, terms[i]);
            if (!inTitle && !inText) return;
            score += inTitle * 20 + Math.min(inText, 30);
          }
          results.push({ pg: pg, score: score, nx: nx });
        });
        results.sort(function (a, b) { return b.score - a.score; });

        var header = '<p>' + results.length + (results.length === 1 ? ' resultado' : ' resultados') +
          ' para «<b>' + escapeHtml(q) + '</b>»</p>';
        if (!results.length) {
          container.innerHTML = header + '<p>No se encontró ninguna página. Prueba con otra palabra.</p>';
          return;
        }
        container.innerHTML = header + '<ol class="buscador-resultados">' + results.map(function (r) {
          var pg = r.pg;
          return '<li><a href="' + root + encodeURI(pg.u) + '">' + escapeHtml(pg.t) + '</a>' +
            (pg.s ? ' <span class="buscador-seccion">— ' + escapeHtml(pg.s) + '</span>' : '') +
            '<div class="buscador-fragmento">' + snippet(pg.x, r.nx, terms) + '</div></li>';
        }).join('') + '</ol>';
      })
      .catch(function () {
        container.innerHTML = '<p>No se pudo cargar el índice de búsqueda.</p>';
      });
  }

  function init() {
    wireSearchBox();
    var container = document.getElementById('buscador-resultados');
    if (container) renderResults(container);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
