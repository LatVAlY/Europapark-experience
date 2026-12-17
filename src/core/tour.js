import { Vector3 } from 'three';

// Eye and target move independently to keep the horizon level across each dolly.
const original = [
  ['Quartier français', [268,1.65,77], [272,1.8,75], [348,14,9], [350,14,10], 39],
  ['Silver Star', [380,1.65,-132], [384,2,-134], [404,30,-84], [404,32,-84], 48],
  ['Iceland', [-96,60,-205], [-63,44,-192], [6,17,-292], [25,18,-297], 47],
  ['La fontaine', [272,1.48,61], [274,1.6,64], [290,3.2,52], [290,3.6,52], 36],
  ['The skyline', [205,86,180], [250,66,156], [350,24,0], [355,22,-18], 45],
  ['Across the lake', [-62,5,50], [-42,3,44], [170,14,30], [175,16,24], 38],
  ['Promenade', [305,1.65,63], [302,1.7,66], [255,6,42], [254,6,42], 44],
];
const mapped = [
  ['Quartier français',[-31,2.1,-139],[-35,1.95,-141],[-76,12,-151],[-74,11,-151],51],
  ['WODAN',[-174,21,471],[-154,17,479],[-202,14,551],[-193,15,553],49],
  ['Silver Star',[-82,40,-373],[-103,46,-389],[-191,38,-308],[-199,38,-302],44],
  ['German Alley',[24,3,-298],[34,2,-294],[75,4,-276],[75,5,-276],49],
  ['Eurosat',[-29,62,-99],[-47,51,-88],[-84,17,-161],[-85,14,-161],43],
  ['Iceland',[-344,68,361],[-322,53,383],[-228,17,456],[-210,12,460],48],
  ['Adventure Land',[56,50,175],[35,36,185],[6,0,243],[7,2,249],50],
  ['Euro-Tower',[93,59,-89],[88,47,-70],[-30,27,-126],[-27,23,-117],47],
];
export function createTour(camera, scene, audio, rust) {
  const shots = rust ? mapped : original;
  const menu = document.getElementById('menu'), caption = document.getElementById('caption');
  const labels = [], look = new Vector3(), end = new Vector3();
  scene.traverse(o => { if (o.userData.label && o.visible) labels.push(o); });
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let elapsed = 0, playing = false;
  function play(on) {
    playing = on;
    elapsed = 0;
    menu.classList.toggle('screening', on);
    if (on) audio.start();
    else { audio.music('french', 0); audio.ambient(0,0); }
  }
  document.getElementById('watch').onclick = () => play(true);
  document.getElementById('back').onclick = () => play(false);
  return {
    leave() { play(false); for (const label of labels) label.visible = true; },
    update(dt) {
      for (const label of labels) label.visible = false;
      if (playing) { audio.ambient(0.75, dt); audio.music('french', audio.muted ? 0 : 0.38); }
      if (playing || !motion.matches) elapsed += Math.min(dt, .15);
      if (elapsed >= 9 * shots.length) play(false);
      const index = Math.floor(elapsed / 9), u = elapsed / 9 - index;
      const [title, a, b, c, d, fov] = shots[index];
      const captionText = '0' + (index + 1) + '   /   ' + title;
      if (caption.textContent !== captionText) caption.textContent = captionText;
      const e = u*u*(3-2*u);
      camera.position.fromArray(a).lerp(end.fromArray(b), e);
      camera.lookAt(look.fromArray(c).lerp(end.fromArray(d), e));
      camera.fov = fov + Math.max(0, 1.4-camera.aspect)*20;
      camera.updateProjectionMatrix();
    }
  };
}
