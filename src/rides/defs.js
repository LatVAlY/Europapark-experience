// Every track ride in the park: real figures, and a layout authored with the turtle.
// origin: station position in park coordinates, rot: compass bearing of the layout's local north.
import * as THREE from 'three';
import { Turtle } from './turtle.js';
import { fx } from '../world/fx.js';

export const TRACK_RIDES = [
  {
    id: 'silverstar', name: 'Silver Star', area: 'france', kind: 'Hyper coaster',
    facts: { Opened: '2002', Maker: 'Bolliger & Mabillard', Height: '73 m', Drop: '67 m', 'Top speed': '127 km/h', Length: '1,620 m', 'G-force': 'up to 4 g' },
    blurb: 'For years the tallest coaster in Europe: a 73 m chain lift, a 67 m drop and airtime hills that throw you out of the seat.',
    origin: [440, 140], rot: 0, track: 'steel', boxSpine: true, aFrame: true, railColor: 0xc9ced4, spineColor: 0xc9ced4, supportColor: 0xc9ced4, supportR: 0.45, supportSpacing: 10,
    vehicle: 'hyper', cars: 5, carGap: 3.0, carOpts: { rows: 2, per: 4, trim: 0x2a4fa0, seat: 0x1b2a55 }, carColor: 0x9da6b0, stationRoof: 0x2a4fa0, friction: 0.010, exciteV: 22,
    layout() {
      const t = new Turtle(0, 1.5, 0, 0);
      t.sec('station', { speed: 2.2, stop: 16 }).tag('Station — Grand Prix of Europe').straight(30);
      t.sec('powered', { speed: 3.5 }).tag('Into the lift').turn(-90, 14).straight(8).turn(90, 14);
      t.sec('lift', { speed: 4.6, hold: true }).tag('Chain lift — 73 m').lift(71.5, 30, 22);
      t.sec('free').tag('Over the top').line(5);
      t.tag('First drop — 67 m').drop(69, { angle: 66, rt: 20, rb: 50 });
      t.line(14).tag('Camelback — airtime!').hill(50, { angle: 42, rc: 26, rv: 50 }).line(10);
      t.tag('Overbanked turnaround').turn(180, 34, { dy: 18, e: 'hill' }).line(10);
      t.tag('Airtime hill').hill(30, { angle: 38, rc: 26, rv: 40 }).line(8);
      t.sec('brake', { speed: 23.5, decel: 3.8 }).tag('Stengel turn').turn(-70, 40).turn(70, 40).sec('free');
      t.tag('Speed hill').hill(20, { angle: 32, rc: 22, rv: 34 });
      t.tag('Bunny hops').hill(11, { angle: 26, rc: 20, rv: 25 }).hill(7, { angle: 22, rc: 18, rv: 22 });
      t.sec('brake', { speed: 6 }).tag('Brake run').straight(40);
      t.sec('powered', { speed: 3 }).tag('Back to the station').straight(30).turn(180, 16);
      return t.home({ approach: 16 });
    },
  },
  {
    id: 'bluefire', name: 'blue fire Megacoaster', area: 'iceland', kind: 'Launched coaster',
    facts: { Opened: '2009', Maker: 'Mack Rides', Height: '38 m', 'Top speed': '100 km/h', Launch: '0–100 km/h in 2.5 s', Inversions: '4', Length: '1,056 m' },
    blurb: 'A dark ride through a gas plant, then a launch from 0 to 100 km/h in 2.5 seconds, a 32 m loop, a twisted horseshoe roll and a heartline roll.',
    origin: [-70, -330], rot: 0, track: 'steel', truss: true, railColor: 0x1f4fbf, spineColor: 0x1f4fbf, supportColor: 0x8d949c, vehicle: 'launch', cars: 5, carGap: 2.6,
    carOpts: { rows: 2, per: 2, trim: 0xff7a1a, otsr: false }, carColor: 0x1d2a44, stationRoof: 0x1f4fbf, showColor: 0x6d7c8c, exciteV: 18,
    layout() {
      const t = new Turtle(0, 1.5, 0, 0);
      t.sec('station', { speed: 2, stop: 12 }).tag('Station — Gas plant').env('dark').straight(26);
      t.sec('powered', { speed: 3 }).tag('Dark ride: the gas plant').straight(14).turn(90, 10).straight(8);
      t.sec('launch', { speed: 27.8, accel: 11.1 }).tag('LAUNCH — 0 to 100 km/h in 2.5 s').straight(46);
      t.sec('free').env('open').straight(12).tag('Climb').climb(35, { angle: 62, rb: 30, rt: 16 });
      t.tag('Raised turnaround').turn(-180, 17, { dy: -2 });
      t.tag('Drop').drop(32, { angle: 62, rt: 14, rb: 30 });
      t.line(8).tag('Vertical loop').loop({ rb: 18, rt: 8, offset: -4 });
      t.line(10).tag('Twisted horseshoe roll').immelmann(12.5, { dir: 1, side: -3 });
      t.line(6).drop(20, { angle: 45, rt: 14, rb: 26 }).turn(-180, 21);
      t.tag('Heartline roll').roll(30, { turns: 1, hr: 1.3 });
      t.hill(7, { angle: 20, rc: 20, rv: 22 }).turn(-90, 22, { dy: 4 });
      t.tag('Corkscrew').roll(30, { turns: 1, hr: 3.2, dir: -1, dy: -3 });
      t.straight(6, { dy: -1 }).turn(-90, 22);
      t.sec('brake', { speed: 5 }).tag('Brake run').straight(30, { dy: -0.5 });
      t.sec('powered', { speed: 3 }).tag('Return');
      return t.home({ approach: 20 });
    },
  },
  {
    id: 'wodan', name: 'WODAN – Timburcoaster', area: 'iceland', kind: 'Wooden coaster',
    facts: { Opened: '2012', Maker: 'Great Coasters International', Height: '40 m', Drop: '32 m', 'Top speed': '100 km/h', Length: '1,050 m', 'Airtime moments': '7' },
    blurb: 'A Norse-themed wooden twister that dives through its own structure, under blue fire and across Atlantica.',
    origin: [90, -480], rot: 0, track: 'wood', supports: true, vehicle: 'wood', cars: 7, carGap: 2.3, carColor: 0x7a2a1e, carOpts: { trim: 0xd4af37 }, stationRoof: 0x4f7a2c,
    autoBank: 1.1, friction: 0.016, exciteV: 16, supportSpacing: 4.5,
    layout() {
      const t = new Turtle(0, 1.5, 0, 0);
      t.sec('station', { speed: 2, stop: 12 }).tag('Station — Viking hall').straight(26);
      t.sec('powered', { speed: 3 }).turn(180, 12);
      t.sec('lift', { speed: 4, hold: true }).tag('Chain lift — 40 m').lift(38.5, 35, 16);
      t.sec('free').tag('Crest').line(4).turn(-90, 16, { dy: -1 });
      t.tag('First drop — 32 m').drop(32, { angle: 52, rt: 16, rb: 32 });
      t.tag('Twisting climb').turn(-150, 26, { dy: 16 });
      t.tag('Airtime!').hill(5, { angle: 22, rc: 18, rv: 24 }).drop(14, { angle: 40, rt: 18, rb: 26 });
      t.tag('Through the structure').turn(-150, 18, { dy: 5 });
      t.tag('Double down').drop(8, { angle: 35, rt: 14, rb: 22 }).line(4).drop(3, { angle: 25, rt: 14, rb: 18 });
      t.tag('Banked S-curve').turn(-90, 20, { dy: 2 }).straight(4).turn(110, 17, { dy: -3 });
      t.straight(7).tag('Ejector airtime').hill(6, { angle: 26, rc: 13, rv: 20 }).hill(5, { angle: 22, rc: 13, rv: 18 });
      t.tag('Helix finale').turn(-260, 15, { dy: -0.5, e: 'linear' });
      t.straight(8).sec('brake', { speed: 5 }).tag('Brake run').straight(24);
      t.sec('powered', { speed: 3 });
      return t.home({ approach: 18 });
    },
  },
  {
    id: 'voltron', name: 'Voltron Nevera', area: 'croatia', kind: 'Multi-launch coaster',
    facts: { Opened: '2024', Maker: 'Mack Rides', Height: '32.5 m', 'Top speed': '100 km/h', Launches: '4', Inversions: '7', Length: '1,385 m' },
    blurb: 'Nikola Tesla\'s lab in Croatia: four launches, seven inversions — the launched coaster with the most inversions in the world.',
    origin: [300, -470], rot: 90, track: 'steel', railColor: 0x15171c, spineColor: 0x15171c, supportColor: 0x9a9fa6, vehicle: 'launch', cars: 4, carGap: 2.6,
    carOpts: { rows: 2, per: 2, trim: 0x3ad7ff }, carColor: 0x23262d, stationRoof: 0x23262d, showColor: 0x2e3238, exciteV: 18,
    layout() {
      const t = new Turtle(0, 1.5, 0, 0);
      t.sec('station', { speed: 2, stop: 12 }).tag('Station — Tesla\'s laboratory').env('dark').straight(26);
      t.sec('launch', { speed: 26, accel: 10 }).tag('Launch 1').straight(40);
      t.sec('free').env('open').tag('Top hat').climb(30.5, { angle: 88, rb: 16, rt: 8 }).line(3).drop(26.5, { angle: 88, rt: 8, rb: 24 });
      t.line(6).tag('Climb to the dive').climb(20, { angle: 40, rb: 28, rt: 18 });
      t.tag('Dive loop').diveLoop(9, { dir: 1, side: 5 });
      t.line(10).turn(-15, 30).turn(15, 30);
      t.sec('launch', { speed: 25, accel: 9 }).tag('Launch 2').straight(30);
      t.sec('free').tag('Vertical loop').loop({ rb: 20, rt: 8, offset: -4 });
      t.line(6).tag('Zero-g roll').climb(6, { angle: 18, rb: 30, rt: 30 }).roll(30, { turns: 1, hr: 1.3 }).drop(6, { angle: 18, rt: 30, rb: 30 });
      t.turn(-180, 17, { dy: 1 });
      t.sec('launch', { speed: 24, accel: 9 }).tag('Launch 3').straight(30);
      t.sec('free').tag('Immelmann').immelmann(12, { dir: -1, side: -4 });
      t.line(6).drop(19, { angle: 45, rt: 14, rb: 28 });
      t.tag('Corkscrew').roll(30, { turns: 1, hr: 3.2, dir: 1 });
      t.line(6).turn(-180, 17.5);
      t.sec('launch', { speed: 22, accel: 8 }).tag('Launch 4').straight(26);
      t.sec('free').tag('Heartline roll').roll(28, { turns: 1, hr: 1.3 });
      t.line(6).tag('Inline twist').roll(24, { turns: 1, hr: 1.3, dir: -1 });
      t.hill(8, { angle: 25, rc: 18, rv: 24 }).turn(-180, 25, { dy: -8 });
      t.sec('brake', { speed: 5 }).tag('Brake run').straight(30);
      t.sec('powered', { speed: 3 }).straight(97, { dy: -4 }).turn(180, 13);
      return t.home({ approach: 18 });
    },
  },
  {
    id: 'euromir', name: 'Euro-Mir', area: 'russia', kind: 'Spinning coaster',
    facts: { Opened: '1997', Maker: 'Mack Rides', Height: '28 m', 'Top speed': '80 km/h', Length: '980 m', Cars: 'four seats, spinning' },
    blurb: 'Rides up and spirals down between mirrored towers in seats that turn as the train swings through the curves.',
    origin: [220, -215], rot: 0, track: 'steel', railColor: 0xd9d9d9, spineColor: 0xb01e1e, supportColor: 0xeaeaea, vehicle: 'spinner', cars: 4, carGap: 3.6,
    carColor: 0xc0392b, carOpts: { trim: 0xd4af37 }, stationRoof: 0x2f80c9, spinK: 1.6, exciteV: 15, autoBank: 1,
    layout() {
      const t = new Turtle(0, 1.5, 0, 0);
      t.sec('station', { speed: 2, stop: 14 }).tag('Station — Cosmodrome').straight(30);
      t.sec('powered', { speed: 3 }).turn(90, 12);
      t.sec('lift', { speed: 3.5, hold: true }).tag('Lift up the mirror tower — 28 m').lift(27, 35, 12);
      t.sec('free').tag('Spiral down the towers').line(6).helix(1.25, 14, -10, -1);
      t.tag('Swoop between towers').drop(9, { angle: 30, rt: 16, rb: 22 }).turn(160, 18, { dy: 2 }).hill(4, { angle: 20, rc: 14, rv: 18 });
      t.tag('Second spiral').helix(1.0, 12, -4.5, 1);
      t.tag('Low fly-by').straight(20).turn(-140, 18, { dy: -4 });
      t.sec('brake', { speed: 4 }).straight(22);
      t.sec('powered', { speed: 3 }).turn(-150, 10);
      return t.home({ approach: 20 });
    },
    scenery: 'mirrorTowers',
  },
  {
    id: 'eurosat', name: 'Eurosat – CanCan Coaster', area: 'france', kind: 'Indoor dark coaster',
    facts: { Opened: '1989 (re-themed 2018)', Maker: 'Mack Rides', Height: '25.5 m', 'Top speed': '60 km/h', Length: '873 m', Building: 'geodesic sphere, 45 m' },
    blurb: 'Inside the silver sphere: a spiral lift into the dark, then a dance through the Moulin Rouge in the dark at 60 km/h.',
    origin: [300, -40], rot: 0, track: 'steel', railColor: 0xe0e0e0, spineColor: 0xb2224c, supportColor: 0x555555, vehicle: 'family', cars: 6, carGap: 2.3,
    carColor: 0xb2224c, carOpts: { trim: 0xf2c14e }, noStation: false, stationRoof: 0xb2224c, darkSupports: true, exciteV: 12,
    layout() {
      const t = new Turtle(0, 1.5, 22, 0);
      t.sec('station', { speed: 2, stop: 12 }).tag('Station — Place du Tertre').straight(26);
      t.env('dark').sec('lift', { speed: 3, hold: true }).tag('Spiral lift into the dome').helix(1.5, 12, 24, 1);
      t.sec('free').tag('Under the stars of Paris').turn(-200, 6, { dy: -3 });
      t.tag('Moulin Rouge').helix(1.0, 7, -4.5, 1);
      t.sec('brake', { speed: 10, decel: 4 }).straight(4).sec('free').tag('CanCan!').drop(4, { angle: 25, rt: 9, rb: 12 }).turn(-180, 8, { dy: -1.5 });
      t.tag('Final spiral').turn(-90, 9, { dy: -0.5 }).turn(-180, 9, { dy: -6 });
      t.sec('brake', { speed: 4 }).straight(16, { dy: -2.5 });
      t.env('open').sec('powered', { speed: 3 }).turn(-70, 19.8).straight(41, { dy: -2 }).turn(-180, 4);
      return t.home({ approach: 14 });
    },
    scenery: 'sphere',
  },
  {
    id: 'arthur', name: 'Arthur – The Ride', area: 'minimoys', kind: 'Suspended dark-ride coaster',
    facts: { Opened: '2014', Maker: 'Mack Rides', 'Top speed': '45 km/h', Length: '550 m', Height: '~20 m', Theme: 'Arthur and the Minimoys' },
    blurb: 'Shrunk to the size of a Minimoy: a powered suspended coaster through giant grass, flowers and the kingdom under the garden.',
    origin: [230, 300], rot: 0, track: 'suspended', railColor: 0x5b3a1a, spineColor: 0x5b3a1a, supportColor: 0x6b4a2a, vehicle: 'suspended', cars: 3, carGap: 2.6,
    carColor: 0x8a5a2a, autoBank: 1.2, vOffset: 0, showColor: 0x4f6a2a, exciteV: 11, stationLen: 24, clear: 9,
    layout() {
      const t = new Turtle(0, 6.5, 0, 0);
      t.sec('station', { speed: 1.5, stop: 10 }).tag('Station — Arthur\'s house').env('dark').straight(22);
      t.sec('powered', { speed: 3.5 }).tag('The Kingdom of the Minimoys').turn(90, 12).straight(16).turn(-120, 10).straight(10);
      t.sec('lift', { speed: 3, hold: true }).tag('Up the stalk').lift(14, 25, 10);
      t.sec('free').env('open').tag('Into the garden').line(6).drop(8, { angle: 35, rt: 12, rb: 16 }).turn(-140, 14, { dy: -1 }).hill(3, { angle: 18, rc: 12, rv: 14 });
      t.tag('Swoop past the flowers').turn(120, 12, { dy: -3 }).drop(2, { angle: 15, rt: 10, rb: 10 }).turn(-160, 11);
      t.sec('powered', { speed: 3.5 }).env('dark').tag('Back underground').straight(12).turn(-90, 10).straight(24).turn(120, 12).straight(70).turn(-180, 7.35);
      return t.home({ approach: 16 });
    },
  },
  {
    id: 'poseidon', name: 'Poseidon', area: 'greece', kind: 'Water coaster',
    facts: { Opened: '2000', Maker: 'Mack Rides', Height: '23 m', 'Top speed': '70 km/h', Length: '836 m', Splashdowns: '2' },
    blurb: 'Through the Greek temple and two great drops into the water — part coaster, part boat ride.',
    oy: 0.8, origin: [-70, -170], rot: 90, track: 'steel', railColor: 0xf3f3f3, spineColor: 0x2b6cb0, supportColor: 0xf3f3f3, vehicle: 'boat', cars: 1, carGap: 7,
    carColor: 0x2b6cb0, carOpts: { trim: 0xd4af37 }, stationRoof: 0x2b6cb0, splashAt: ['Splashdown 1', 'Splashdown 2'], exciteV: 15,
    layout() {
      const t = new Turtle(0, 0.6, 0, 0);
      t.sec('station', { speed: 2, stop: 12 }).tag('Harbour station').env('water').straight(26);
      t.sec('powered', { speed: 3 }).env('open').turn(-90, 12);
      t.sec('lift', { speed: 4, hold: true }).tag('Lift 1 — 23 m').lift(22.4, 30, 14);
      t.sec('free').line(5).turn(160, 14, { dy: -1 });
      t.tag('Drop 1').drop(20.5, { angle: 45, rt: 14, rb: 26 });
      t.env('water').tag('Splashdown 1').sec('splash', { speed: 5, decel: 12 }).straight(30);
      t.sec('powered', { speed: 3.5 }).tag('Through the temple').turn(-120, 18).straight(20).env('open');
      t.sec('lift', { speed: 4, hold: true }).tag('Lift 2').lift(16, 30, 12);
      t.sec('free').turn(-130, 12, { dy: -2 }).tag('Drop 2').drop(13.5, { angle: 40, rt: 12, rb: 22 });
      t.env('water').tag('Splashdown 2').sec('splash', { speed: 5, decel: 12 }).straight(30);
      t.sec('powered', { speed: 3 }).tag('Back to harbour').straight(100, { dy: -1.4 }).turn(-90, 10).straight(40.8).turn(-90, 10);
      return t.home({ approach: 12 });
    },
  },
  {
    id: 'atlantica', name: 'Atlantica SuperSplash', area: 'portugal', kind: 'Splash coaster',
    facts: { Opened: '2005', Maker: 'Mack Rides', Height: '30 m', 'Top speed': '80 km/h', Length: '390 m', Drop: '30 m into the water' },
    blurb: 'Portuguese explorers set sail: a 30 m lift, a turn on top and a plunge into the lake that soaks everyone on the bridge.',
    oy: 0.8, origin: [-150, -180], rot: 270, track: 'steel', railColor: 0xf0f0f0, spineColor: 0x8a5a2a, supportColor: 0xf0f0f0, vehicle: 'boat', cars: 1, carGap: 7, carOpts: { mast: true, trim: 0xd4af37 },
    carColor: 0x6b3f1f, stationRoof: 0xc0643a, splashAt: ['SPLASH!', 'Second splash'], exciteV: 15,
    layout() {
      const t = new Turtle(0, 0.6, 0, 0);
      t.sec('station', { speed: 2, stop: 12 }).tag('Harbour of Lisbon').env('water').straight(26);
      t.sec('powered', { speed: 3 }).env('open').turn(90, 12);
      t.sec('lift', { speed: 4, hold: true }).tag('Lift — 30 m').lift(29.4, 32, 14);
      t.sec('free').tag('Turn at the top').line(4).turn(-170, 10, { dy: -2 });
      t.tag('The big plunge').drop(27.5, { angle: 55, rt: 12, rb: 30 });
      t.env('water').tag('SPLASH!').sec('splash', { speed: 7, decel: 14 }).straight(24);
      t.sec('free').env('open').tag('Over the hill').hill(5, { angle: 20, rc: 14, rv: 18 });
      t.env('water').tag('Second splash').sec('splash', { speed: 4, decel: 10 }).straight(20);
      t.sec('powered', { speed: 3 }).turn(-120, 14);
      return t.home({ approach: 18 });
    },
  },
  {
    id: 'pegasus', name: 'Pegasus', area: 'greece', kind: 'Family coaster',
    facts: { Opened: '2006', Maker: 'Mack Rides', Height: '15 m', 'Top speed': '65 km/h', Length: '410 m', Type: 'YoungStar coaster' },
    blurb: 'A winged horse of a family coaster: fast low turns and little hops around the Greek hillside.',
    origin: [190, -170], rot: 0, track: 'steel', railColor: 0xf2c14e, spineColor: 0xf2c14e, supportColor: 0xffffff, vehicle: 'family', cars: 6, carGap: 2.3, carColor: 0xffffff, carOpts: { trim: 0x1f5fa8 },
    stationRoof: 0x1f5fa8, exciteV: 12,
    layout() {
      const t = new Turtle(0, 1.5, 0, 0);
      t.sec('station', { speed: 2, stop: 10 }).tag('Station').straight(20);
      t.sec('lift', { speed: 3.5, hold: true }).tag('Lift — 15 m').lift(13.5, 30, 10);
      t.sec('free').line(4).turn(-180, 9, { dy: -1 }).tag('Drop').drop(11, { angle: 40, rt: 10, rb: 16 });
      t.tag('Swoops').turn(140, 12, { dy: 4 }).hill(3, { angle: 18, rc: 10, rv: 12 }).turn(-160, 10, { dy: -3 }).hill(2.5, { angle: 16, rc: 10, rv: 12 });
      t.turn(120, 12, { dy: -1 }).sec('brake', { speed: 4 }).straight(16);
      t.sec('powered', { speed: 3 });
      return t.home({ approach: 14 });
    },
  },
  {
    id: 'matterhorn', name: 'Matterhorn-Blitz', area: 'switzerland', kind: 'Wild mouse',
    facts: { Opened: '1999', Maker: 'Mack Rides', Height: '~20 m', 'Top speed': '60 km/h', Lifts: 'two elevator lifts', Length: '480 m' },
    blurb: 'Little cars race through hairpin bends on the Matterhorn — the brakes come late and the cars feel like they will fly off the edge.',
    origin: [-380, -20], rot: 0, track: 'mouse', railColor: 0xc0392b, spineColor: 0xc0392b, supportColor: 0x8a5a3a, vehicle: 'mouse', cars: 1, carGap: 3, carColor: 0xc0392b, carOpts: { trim: 0xffffff },
    autoBank: 0, stationRoof: 0xb03030, exciteV: 12, supportSpacing: 6, supportR: 0.2, friction: 0.02,
    layout() {
      const t = new Turtle(0, 1.5, 0, 0);
      t.sec('station', { speed: 2, stop: 8 }).tag('Zermatt station').straight(18);
      t.sec('lift', { speed: 3.5, hold: true }).tag('Lift up the mountain').lift(17.5, 40, 6);
      t.sec('free').tag('Hairpins!').straight(14);
      for (let k = 0; k < 3; k++) { t.sec('brake', { speed: 4.5 }).straight(2).sec('free').turn(k % 2 ? 180 : -180, 3.2).straight(16, { dy: -0.6 }); }
      t.tag('Drop').drop(6, { angle: 35, rt: 6, rb: 10 }).straight(6).turn(90, 5).drop(4, { angle: 30, rt: 6, rb: 10 }).turn(-180, 4.5);
      t.sec('lift', { speed: 3.5, hold: true }).tag('Second lift').lift(6, 35, 5);
      t.sec('free').tag('Down the Matterhorn').drop(7, { angle: 35, rt: 6, rb: 12 }).turn(180, 6, { dy: -1 }).drop(4, { angle: 30, rt: 6, rb: 10 }).turn(-120, 8, { dy: -1 });
      t.sec('brake', { speed: 4 }).straight(14);
      t.sec('powered', { speed: 2.5 });
      return t.home({ approach: 12 });
    },
  },
  {
    id: 'bobbahn', name: 'Schweizer Bobbahn', area: 'switzerland', kind: 'Bobsled coaster',
    facts: { Opened: '1985', Maker: 'Mack Rides', 'Top speed': '50 km/h', Length: '487 m', Type: 'free-running bobsled in a trough' },
    blurb: 'Sleds race freely down a fibreglass half-pipe through the Swiss Alps, riding high on the banks in every curve.',
    origin: [-420, -120], rot: 0, track: 'bob', vehicle: 'bob', cars: 4, carGap: 3.0, carColors: [0xc0392b, 0x2b6cb0, 0xf2c14e, 0x27ae60], autoBank: 1.4, bankMax: 85,
    supportColor: 0x8a6a4a, supportR: 0.2, stationRoof: 0x6a3a24, friction: 0.018, exciteV: 11,
    layout() {
      const t = new Turtle(0, 1.5, 0, 0);
      t.sec('station', { speed: 2, stop: 12 }).tag('St. Moritz start house').straight(22);
      t.sec('lift', { speed: 3.5, hold: true }).tag('Lift').lift(18, 25, 12);
      t.sec('free').tag('Start of the run').straight(8, { dy: -0.5 }).turn(-160, 12, { dy: -3 });
      t.tag('Kreisel').helix(1.0, 10, -5, 1);
      t.tag('S-bends').turn(-90, 14, { dy: -1.5 }).turn(120, 12, { dy: -2 }).turn(-50, 11, { dy: -1 }).turn(-35, 13, { dy: -1 }).turn(70, 13, { dy: -1.5 }).turn(-35, 13, { dy: -1 }).straight(10, { dy: -0.3 });
      t.sec('brake', { speed: 10, decel: 4 }).straight(15, { dy: -0.2 }).sec('free').tag('Horseshoe').turn(-180, 7.6, { dy: -1 });
      t.sec('brake', { speed: 4 }).straight(6);
      t.sec('powered', { speed: 2.5 });
      return t.home({ approach: 8 });
    },
  },
  {
    id: 'alpenexpress', name: 'Alpenexpress Enzian', area: 'austria', kind: 'Mine train',
    facts: { Opened: '1984', Maker: 'Mack Rides', 'Top speed': '~50 km/h', Length: '~470 m', Highlight: 'through the Enzian gentian distillery and under the log flume' },
    blurb: 'A powered alpine train that races through the mountain and the gentian schnapps distillery.',
    origin: [-345, -300], rot: 0, track: 'steel', railColor: 0x6a4a2a, spineColor: 0x3a2a1a, supportColor: 0x5a3a24, vehicle: 'mine', cars: 6, carGap: 2.3, carColor: 0x2f5f3a, carOpts: { trim: 0xd4af37 },
    stationRoof: 0x7a2a1e, autoBank: 1, exciteV: 12,
    layout() {
      const t = new Turtle(0, 1.5, 0, 0);
      t.sec('station', { speed: 2, stop: 10 }).tag('Tyrolean station').straight(22);
      t.sec('boost', { speed: 9 }).tag('Into the mountain').turn(-90, 14, { dy: 4 }).env('tunnel').straight(50, { dy: 2 });
      t.tag('Enzian distillery').turn(-160, 12).env('open');
      t.sec('free').tag('Alpine swoops').drop(5, { angle: 22, rt: 14, rb: 16 }).straight(20).turn(120, 13, { dy: 1 }).hill(3, { angle: 16, rc: 12, rv: 14 }).straight(15);
      t.sec('boost', { speed: 10 }).turn(-170, 12, { dy: 1 }).env('tunnel').straight(33.15, { dy: -2 }).env('open');
      t.sec('free').turn(30, 14).turn(-90, 12, { dy: -1 });
      t.sec('brake', { speed: 4 }).straight(14);
      t.sec('powered', { speed: 3 });
      return t.home({ approach: 14 });
    },
  },
  {
    id: 'flume', name: 'Tiroler Wildwasserbahn', area: 'austria', kind: 'Log flume',
    facts: { Opened: '1983', Maker: 'Mack Rides', Drops: '2', Boats: 'tree-trunk logs', Theme: 'Tyrolean saw mill' },
    blurb: 'Climb aboard a log, drift through the Tyrolean saw mill and drop twice down the flumes.',
    origin: [-285, -230], rot: 0, track: 'trough', vehicle: 'log', cars: 1, carGap: 5, carColor: 0x8a6440, supportColor: 0x8a6a4a, supportR: 0.22, autoBank: 0.4,
    stationRoof: 0x7a2a1e, splashAt: ['Big drop', 'Second drop'], flow: 0.35, exciteV: 10,
    layout() {
      const t = new Turtle(0, 1.0, 0, 0);
      t.sec('station', { speed: 1.5, stop: 10 }).tag('Saw mill landing').straight(22);
      t.sec('powered', { speed: 2.6 }).tag('Drifting through the forest').straight(6).turn(90, 10).straight(8).turn(-180, 8).straight(24).turn(-90, 8);
      t.sec('lift', { speed: 2.4, hold: true }).tag('Conveyor lift').lift(8, 25, 8);
      t.sec('powered', { speed: 2.6 }).tag('High channel').straight(20).turn(180, 7).straight(4);
      t.sec('free').tag('Second drop').drop(6.5, { angle: 30, rt: 8, rb: 12 });
      t.sec('splash', { speed: 2.6, decel: 8 }).straight(6).sec('powered', { speed: 2.6 }).straight(2);
      t.sec('lift', { speed: 2.4, hold: true }).tag('Up to the big one').lift(14, 25, 8);
      t.sec('powered', { speed: 2.4 }).straight(4).turn(-180, 7);
      t.sec('free').tag('Big drop').drop(13.5, { angle: 42, rt: 8, rb: 16 });
      t.sec('splash', { speed: 2.8, decel: 10 }).straight(8).sec('powered', { speed: 2.6 }).straight(57, { dy: -2 }).turn(-90, 10).straight(22).turn(-90, 10);
      return t.home({ approach: 16 });
    },
  },
  {
    id: 'fjord', name: 'Fjord-Rafting', area: 'scandinavia', kind: 'River rapids',
    facts: { Opened: '1992', Maker: 'Intamin', Boats: 'round rafts', Length: '~450 m', Warning: 'you will get wet' },
    blurb: 'Round rafts spin down a wild Scandinavian river between rocks, waterfalls and whirlpools.',
    origin: [-130, -420], rot: 270, track: 'river', riverWidth: 8, oy: 1.3, vehicle: 'raft', cars: 1, carGap: 5, carColor: 0xf2c14e, supports: false, noStation: false, spinK: 0.6, spinNoise: 0.9,
    stationRoof: 0xa8322b, flow: 0.7, vOffset: -0.25, autoBank: 0, exciteV: 6, splashAt: ['Rapids', 'Waterfall'],
    layout() {
      const t = new Turtle(0, 0.4, 0, 0);
      t.sec('station', { speed: 1.2, stop: 8 }).tag('Fjord landing').straight(18);
      t.sec('powered', { speed: 3 }).tag('Out on the river').turn(60, 30).straight(20);
      t.sec('powered', { speed: 4.5 }).tag('Rapids').turn(-90, 25).straight(24).turn(70, 20);
      t.sec('powered', { speed: 2.5 }).tag('Whirlpool').turn(-160, 16);
      t.sec('powered', { speed: 5 }).tag('Waterfall').straight(30).turn(120, 22);
      t.sec('powered', { speed: 3 }).tag('Calm water').straight(20).turn(-80, 25);
      return t.home({ approach: 16 });
    },
    tick(ride, dt, t) { for (const c of ride.cars) c.position.y += Math.sin(t * 3 + ride.sim.s * 0.3) * 0.08 * Math.min(1, ride.sim.v / 3); },
  },
  {
    id: 'volodavinci', name: 'Volo da Vinci', area: 'italy', kind: 'Pedal-powered sky ride',
    facts: { Type: 'Suspended pedal ride', Power: 'your own legs', Theme: 'Leonardo da Vinci’s flying machines' },
    blurb: 'Pedal one of Leonardo da Vinci’s flying machines along a rail high above the Italian piazza.',
    origin: [-100, 230], rot: 0, track: 'suspended', railColor: 0x8a6a3a, spineColor: 0x6b4a2a, supportColor: 0x8a6a3a, vehicle: 'davinci', cars: 4, carGap: 5,
    carColor: 0xc9a74a, autoBank: 0.2, exciteV: 99, stationLen: 18, clear: 6, supportSpacing: 8,
    layout() {
      const t = new Turtle(0, 6.5, 0, 0);
      t.sec('station', { speed: 1.2, stop: 10 }).tag('Leonardo’s workshop').straight(18);
      t.sec('powered', { speed: 1.6 }).tag('Take off — pedal!').straight(10, { dy: 2 }).turn(90, 9).straight(14);
      t.tag('Over the piazza').turn(-100, 8, { dy: 1 }).straight(10).turn(-80, 8);
      t.tag('Past the bell tower').straight(26, { dy: -1 }).turn(-90, 9).straight(8);
      t.tag('Gliding home').straight(62, { dy: -2 }).turn(-180, 6.85);
      return t.home({ approach: 14 });
    },
  },
  {
    id: 'castello', name: 'Castello dei Medici', area: 'italy', kind: 'Haunted castle dark ride',
    facts: { Type: 'Dark ride', Theme: 'a haunted Renaissance castle of the Medici', Cars: 'slow, enclosed' },
    blurb: 'Roll through the ghost-filled halls of a Renaissance castle: the great hall, the portrait gallery, the crypt and a banquet of phantoms.',
    origin: [-250, 345], rot: 0, track: 'rail', vehicle: 'family', cars: 2, carGap: 2.4, carColor: 0x3a2a4a, supports: false, autoBank: 0, exciteV: 99,
    showColor: 0x2a2430, stationRoof: 0x6b2a2a, clear: 6, darkSupports: true,
    layout() {
      const t = new Turtle(0, 0.5, 0, 0);
      t.sec('station', { speed: 1.0, stop: 10 }).tag('The castle gate').straight(14);
      t.env('dark').sec('powered', { speed: 1.4 }).tag('The great hall').straight(8).turn(90, 5).straight(8);
      t.tag('The portrait gallery').turn(-90, 5).straight(10).turn(-90, 5);
      t.tag('Down into the crypt').straight(18).turn(-90, 5).straight(6);
      t.tag('The phantom banquet').turn(90, 5).turn(-90, 5).straight(4);
      t.tag('Out of the curse').straight(2).env('open').straight(32).turn(-90, 5).straight(10).turn(-90, 5);
      return t.home({ approach: 10 });
    },
    scenery: 'ghosts',
  },
  {
    id: 'snorri', name: 'Snorri Touren', area: 'scandinavia', kind: 'Underwater dark ride',
    facts: { Type: 'Family dark ride', Host: 'Snorri the octopus', Setting: 'the underwater world of Rulantica' },
    blurb: 'Snorri the octopus takes you on a gentle tour of the glowing underwater world of Rulantica: jellyfish, coral and sunken treasure.',
    origin: [-150, -312], rot: 0, track: 'rail', vehicle: 'family', cars: 2, carGap: 2.4, carColor: 0x2b8aa0, supports: false, autoBank: 0, exciteV: 99,
    showColor: 0x2a5a78, stationRoof: 0x2b8aa0, clear: 5, darkSupports: true,
    layout() {
      const t = new Turtle(0, 0.5, 0, 0);
      t.sec('station', { speed: 1.0, stop: 5 }).tag('Snorri’s harbour').straight(12);
      t.env('dark').sec('powered', { speed: 1.3 }).tag('Diving down').turn(-90, 4).straight(10).turn(90, 4);
      t.tag('The jellyfish garden').straight(14).turn(90, 4).straight(6).turn(90, 4);
      t.tag('Coral reef').straight(10).turn(-90, 4).straight(4).turn(90, 4);
      t.tag('Sunken treasure').straight(10).env('open').straight(12.5).turn(180, 4);
      return t.home({ approach: 6 });
    },
    scenery: 'underwater',
  },
  {
    id: 'whales', name: 'Whale Adventures – Northern Lights', area: 'iceland', kind: 'Splash battle boats',
    facts: { Type: 'Interactive water ride', Boats: 'with water cannons', Theme: 'whale watching under the northern lights' },
    blurb: 'Sail a whale-watching boat around the Icelandic harbour — and fire your water cannon at the whales, the targets and the people on the shore.',
    origin: [125, -258], rot: 180, oy: 1.0, track: 'river', riverWidth: 7, vehicle: 'raft', cars: 3, carGap: 12, carColor: 0xd94f3d, supports: false, noStation: false,
    stationRoof: 0x1f4f80, flow: 0.4, autoBank: 0, exciteV: 99, spinK: 0.15, spinNoise: 0.2, vOffset: -0.25, clear: 8,
    layout() {
      const t = new Turtle(0, 0, 0, 0);
      t.sec('station', { speed: 1.0, stop: 10 }).tag('Harbour of Reykjavík').straight(14);
      t.sec('powered', { speed: 1.6 }).tag('Whale ahead — fire!').straight(8).turn(90, 13).straight(6).turn(90, 13);
      t.tag('Northern lights cove').straight(16).turn(-30, 20).turn(30, 20).turn(90, 13).straight(4).turn(90, 13);
      return t.home({ approach: 8 });
    },
    scenery: 'whales',
  },
  {
    id: 'batavia', name: 'Piraten in Batavia', area: 'netherlands', kind: 'Boat dark ride',
    facts: { Opened: '1987, rebuilt 2020', Maker: 'Mack Rides', Drops: '2', Boats: '16 seats', Setting: 'the Dutch East Indies port of Batavia' },
    blurb: 'Sail into the pirate-raided port of Batavia — burning warehouses, treasure, and two drops in the dark.',
    origin: [-370, 175], rot: 270, track: 'trough', vehicle: 'boat', cars: 1, carGap: 7, carColor: 0x6b3f1f, carOpts: { wooden: true, trim: 0xd4af37 }, supports: false, autoBank: 0.3, showColor: 0x7a4a2a, troughColor: 0x4a3a2c, troughH: 0.55,
    stationRoof: 0x7d3b28, flow: 0.3, exciteV: 8, splashAt: ['Drop into Batavia', 'Second drop'],
    layout() {
      const t = new Turtle(0, 4.2, 0, 0);
      t.sec('station', { speed: 1.5, stop: 12 }).tag('Harbour of Batavia').straight(24);
      t.env('dark').sec('powered', { speed: 2.2 }).tag('Into the night').turn(90, 10).straight(14);
      t.sec('free').tag('Drop into Batavia').drop(1.7, { angle: 20, rt: 6, rb: 6 }).sec('splash', { speed: 2.4, decel: 6 }).straight(4);
      t.sec('powered', { speed: 2.2 }).tag('The burning warehouses').turn(-150, 9).straight(18).turn(150, 9);
      t.tag('Pirate treasure').straight(16).turn(-90, 10);
      t.sec('free').tag('Second drop').drop(1.7, { angle: 20, rt: 6, rb: 6 }).sec('splash', { speed: 2.4, decel: 6 }).straight(4);
      t.sec('powered', { speed: 2.2 }).turn(-90, 10).straight(44).env('open').straight(6).turn(-90, 10);
      t.sec('lift', { speed: 2, hold: true }).tag('Back to the harbour').straight(16, { dy: 3.4, e: 'linear' });
      t.sec('powered', { speed: 2.2 }).straight(95).turn(-180, 7.9);
      return t.home({ approach: 10 });
    },
    scenery: 'batavia',
  },
  {
    id: 'panorama', name: 'Panoramabahn', area: 'germany', kind: 'Elevated monorail',
    facts: { Opened: '1977', Height: '~8 m', Length: '~2.5 km circuit', Speed: '~20 km/h', View: 'over the lake and half the park' },
    blurb: 'A relaxed lap on the elevated monorail: the best way to see the park, the lake and the coasters from above.',
    origin: [-20, 150], rot: 0, track: 'mono', railColor: 0xe6e2d8, supportColor: 0xe6e2d8, supportR: 0.35, supportSpacing: 14, vehicle: 'mono', cars: 3, carGap: 6, carColor: 0x2d5aa0,
    autoBank: 0.6, stationRoof: 0x2d5aa0, exciteV: 99, vOffset: 0.15, clear: 5,
    layout() {
      const t = new Turtle(0, 8, 0, 270);
      t.sec('station', { speed: 2, stop: 18 }).tag('Panorama station').straight(28);
      t.sec('powered', { speed: 6 }).tag('Over the lake promenade').straight(12);
      ['Ireland', 'Portugal', 'Greece', 'The lake', 'Back towards Germany'].forEach((name) => t.turn(60, 70).tag(name).straight(40));
      return t.home({ approach: 20 });
    },
  },
  {
    id: 'epexpress', name: 'EP-Express', area: 'germany', kind: 'Park railway',
    facts: { Opened: '1975', Gauge: 'narrow gauge', Locomotive: 'steam-style', Route: 'through Germany, Italy and the Netherlands' },
    blurb: 'All aboard the park railway — puffing round the south of the park past the castle and the Dutch windmills.',
    origin: [60, 410], rot: 270, track: 'rail', supports: false, vehicle: 'train', cars: 4, carGap: 5.6, carColors: [0x1d3a2a, 0x8a1e1e, 0x8a1e1e, 0x8a1e1e], autoBank: 0,
    stationRoof: 0x8a1e1e, exciteV: 99, clear: 4,
    layout() {
      const t = new Turtle(0, 0.35, 0, 0);
      t.sec('station', { speed: 2, stop: 16 }).tag('Germany station').straight(30);
      t.sec('powered', { speed: 6 }).tag('Past the castle').straight(110);
      t.tag('Italian countryside').straight(110).turn(180, 26);
      t.tag('Dutch windmill view').straight(110);
      t.tag('Home stretch').straight(80);
      return t.home({ approach: 24 });
    },
    tick(ride, dt) { const ch = ride.cars[0].userData.chimney; if (ch && Math.random() < dt * 12) { const p = ch.getWorldPosition(new THREE.Vector3()); p.y += 0.6; fx.steam(p); } },
  },
];
