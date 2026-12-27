/* The two captures share a camera. Clip one at the divider, keeping both at
   the same scale and position even when the viewport changes. */
(function () {
  "use strict";
  var byId = function (id) { return document.getElementById(id); };
  var pair = byId("scene-pair"), slider = byId("scene-split"), zoom = byId("scene-zoom");
  var places = document.querySelectorAll(".scene-buttons button"), label = byId("scene-name");
  var scenes = {
    paris: ["Paris Métro", "Look at the balcony rails", "12% 0%"],
    brooklyn: ["Brooklyn · Bushwick", "Follow the beams above the wall", "78% 0%"],
    minsk: ["Minsk Metro", "Look at the ironwork above the train", "93% 0%"]
  };
  var request = 0;
  function split() {
    pair.style.setProperty("--split", slider.value + "%");
    pair.querySelector(".sd-label").hidden = slider.value < 25;
    pair.querySelector(".hd-label").hidden = slider.value > 62;
    slider.setAttribute("aria-valuetext", slider.value + "% Free SD, " + (100 - slider.value) + "% Supporter HD");
  }
  slider.addEventListener("input", split);
  split();
  pair.style.setProperty("--focus", scenes.paris[2]);
  zoom.addEventListener("click", function () {
    var close = pair.classList.toggle("close-up");
    zoom.setAttribute("aria-pressed", String(close));
    zoom.textContent = close ? "Full view" : "2× detail";
  });
  places.forEach(function (button) {
    button.addEventListener("click", async function () {
      var city = button.dataset.place, scene = scenes[city], active = ++request;
      var frames = ["sd", "hd"].map(function (edition) {
        var image = new Image();
        image.src = "img/editions/" + city + "-" + edition + ".jpg";
        return image;
      });
      label.textContent = "Loading " + scene[0] + "…";
      // Avoid showing different cities on the two sides during slow downloads.
      try { await Promise.all(frames.map(function (image) { return image.decode(); })); }
      catch (error) {
        if (active === request) { label.textContent = "Couldn’t load that pair. Select a scene to retry."; }
        return;
      }
      if (active !== request) { return; }
      ["sd", "hd"].forEach(function (edition, index) {
        var image = byId("scene-" + edition);
        image.src = frames[index].src;
        image.alt = scene[0] + (index ? " in Supporter HD" : " in Free SD");
      });
      pair.style.setProperty("--focus", scene[2]);
      places.forEach(function (other) { other.setAttribute("aria-pressed", String(other === button)); });
      label.textContent = scene[0] + " · " + scene[1];
    });
  });
})();
