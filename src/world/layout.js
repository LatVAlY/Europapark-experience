// The park plan. x = east, z = south (metres). The main entrance is in the south, in the German area.
export const AREAS = [
  { id: 'germany', name: 'Deutschland', en: 'Germany', c: [0, 330], r: 62, style: 'german', flag: ['#000', '#d00', '#fc0'] },
  { id: 'italy', name: 'Italia', en: 'Italy', c: [-165, 300], r: 50, style: 'italian', flag: ['#009246', '#fff', '#ce2b37'], v: 1 },
  { id: 'netherlands', name: 'Nederland', en: 'Netherlands', c: [-285, 235], r: 52, style: 'dutch', flag: ['#ae1c28', '#fff', '#21468b'] },
  { id: 'england', name: 'England', en: 'England', c: [-345, 70], r: 50, style: 'english', flag: ['#fff', '#c8102e', '#fff'] },
  { id: 'ireland', name: 'Éire', en: 'Ireland', c: [-190, 150], r: 42, style: 'irish', flag: ['#169b62', '#fff', '#ff883e'], v: 1 },
  { id: 'switzerland', name: 'Schweiz', en: 'Switzerland', c: [-350, -130], r: 62, style: 'swiss', flag: ['#d52b1e', '#fff', '#d52b1e'] },
  { id: 'austria', name: 'Österreich', en: 'Austria', c: [-290, -160], r: 58, style: 'austrian', flag: ['#ed2939', '#fff', '#ed2939'] },
  { id: 'scandinavia', name: 'Skandinavien', en: 'Scandinavia', c: [-180, -295], r: 55, style: 'scandi', flag: ['#006aa7', '#fecc00', '#006aa7'], v: 1 },
  { id: 'portugal', name: 'Portugal', en: 'Portugal', c: [-205, -85], r: 50, style: 'portuguese', flag: ['#046a38', '#da291c', '#da291c'] },
  { id: 'iceland', name: 'Ísland', en: 'Iceland', c: [0, -275], r: 70, style: 'iceland', flag: ['#02529c', '#dc1e35', '#02529c'] },
  { id: 'greece', name: 'Ελλάδα', en: 'Greece', c: [40, -135], r: 55, style: 'greek', flag: ['#0d5eaf', '#fff', '#0d5eaf'] },
  { id: 'russia', name: 'Россия', en: 'Russia', c: [300, -150], r: 55, style: 'russian', flag: ['#fff', '#0039a6', '#d52b1e'] },
  { id: 'croatia', name: 'Hrvatska', en: 'Croatia', c: [290, -365], r: 62, style: 'croatian', flag: ['#ff0000', '#fff', '#171796'] },
  { id: 'france', name: 'France', en: 'France', c: [285, 55], r: 66, style: 'french', flag: ['#002395', '#fff', '#ed2939'], v: 1 },
  { id: 'spain', name: 'España', en: 'Spain', c: [-280, -15], r: 45, style: 'spanish', flag: ['#aa151b', '#f1bf00', '#aa151b'] },
  { id: 'luxembourg', name: 'Lëtzebuerg', en: 'Luxembourg', c: [360, 235], r: 45, style: 'luxembourg', flag: ['#ed2939', '#fff', '#00a1de'] },
  { id: 'grimm', name: 'Grimms Märchenwald', en: 'Grimm\u2019s Enchanted Forest', c: [-420, 290], r: 42, style: 'grimm', flag: ['#2e5a2a', '#d4af37', '#2e5a2a'] },
  { id: 'adventure', name: 'Abenteuerland', en: 'Adventure Land', c: [200, 410], r: 40, style: 'adventure', flag: ['#8a5a2a', '#f2c14e', '#2e7d4f'] },
  { id: 'minimoys', name: 'Königreich der Minimoys', en: 'Kingdom of the Minimoys', c: [130, 295], r: 50, style: 'minimoys', flag: ['#5b9a3a', '#f2c14e', '#5b9a3a'] },
];
export const areaById = Object.fromEntries(AREAS.map((a) => [a.id, a]));
export const LAKE = { c: [-20, 40], r: 78 };
export const ENTRANCE = [0, 470];
// promenades: polylines of [x, z]
export const PATHS = [
  [[0, 480], [0, 400], [0, 330], [-80, 318], [-165, 300], [-235, 270], [-285, 235], [-320, 160], [-345, 70], [-340, -30], [-350, -130]],
  [[-350, -130], [-290, -160], [-238, -175], [-235, -260], [-215, -290], [-180, -295], [-100, -290], [0, -275], [140, -300], [230, -335], [290, -365]],
  [[0, 330], [70, 318], [130, 295], [210, 200], [285, 55], [285, -60], [300, -150]],
  [[-165, 300], [-180, 220], [-190, 150], [-150, 90]],
  [[-345, 70], [-260, 110], [-190, 150]],
  [[0, 330], [10, 240], [40, 165], [100, 70], [110, -20], [40, -135]],
  [[-190, 150], [-210, 40], [-205, -85], [-260, -100], [-290, -160]],
  [[-205, -85], [-110, -110], [-110, -250], [0, -275]],
  [[40, -135], [-30, -120], [-110, -110]],
  [[40, -135], [200, -125], [300, -150]],
  [[110, -20], [200, 20], [285, 55]],
  [[-150, 90], [-60, 150], [40, 165]],
  [[-205, -85], [-280, -15], [-345, 70]],
  [[285, 55], [320, 150], [360, 235]],
  [[-285, 235], [-360, 270], [-420, 290]],
  [[130, 295], [170, 360], [200, 410]],
];
