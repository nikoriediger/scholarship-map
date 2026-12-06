(function () { var t = "light"; try { t = localStorage.getItem("sm-theme") || "light"; } catch (e) { } document.documentElement.setAttribute("data-theme", t); })();
