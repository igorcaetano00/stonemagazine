/* Atualiza o câmbio ao vivo no navegador (AwesomeAPI, gratuita) */
(function () {
  var en = document.documentElement.lang === "en";
  fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,CNY-BRL")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j) return;
      Object.keys(j).forEach(function (k) {
        var q = j[k], v = +q.bid, p = +q.pctChange || 0;
        var cor = p > 0 ? "text-emerald-300" : p < 0 ? "text-red-300" : "text-sky-200";
        var seta = p > 0 ? "▲" : p < 0 ? "▼" : "";
        var txt = v.toLocaleString(en ? "en-US" : "pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
        document.querySelectorAll('[data-fx="' + k + '"]').forEach(function (el) {
          el.innerHTML = k.slice(0, 3) + "/" + k.slice(3) + ' <span class="' + cor + '">' + seta + " " + txt +
            ' <span class="text-paper/50">(' + (p > 0 ? "+" : "") + p.toFixed(2) + "%)</span></span>";
        });
      });
      var h = document.getElementById("fx-hora");
      if (h) h.textContent = "AwesomeAPI · " + new Date().toLocaleTimeString(en ? "en-US" : "pt-BR", { hour: "2-digit", minute: "2-digit" });
    })
    .catch(function () {});
})();
