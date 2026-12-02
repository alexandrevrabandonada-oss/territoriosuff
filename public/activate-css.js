(function activateDeferredStyles() {
  var links = document.querySelectorAll('link[data-deferred-stylesheet="true"]');
  for (var i = 0; i < links.length; i++) {
    var link = links[i];
    var href = link.getAttribute("data-href");
    if (href) link.setAttribute("href", href);
    link.setAttribute("rel", "stylesheet");
    link.removeAttribute("as");
    link.removeAttribute("data-deferred-stylesheet");
    link.removeAttribute("data-href");
  }
})();
