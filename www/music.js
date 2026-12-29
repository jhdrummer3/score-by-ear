// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear: what a score is, and everything that can be done to it. Writing, changing, copying,
// moving through it, and saying it in words. Copyright (C) 2026 Carol and Josh (jhdrummer3).
//
// Time is counted in ticks: 96 for a quarter note. A score has bars (time, key, repeats) and staves; each staff has,
// for every bar, two voices: lists of notes and rests that fill the bar. An empty list is an empty bar.
// A note or rest: b = its length without dots, d = dots, t = the number of its triplet or 0, n = its notes from low to high
// (s = step, C is 0; o = octave; a = sharps or flats; l = tied to the next one). A rest has no notes. Also: ar = marks,
// dy = dynamic, tx = words, ch = chord symbol, ly = syllables, ss/se = a slur starts/ends, hs/he = a hairpin starts/ends.
var SBM = (function () {
"use strict";
var Q = 96, STEPS = ["C", "D", "E", "F", "G", "A", "B"], SEMI = [0, 2, 4, 5, 7, 9, 11], SHARPS = [3, 0, 4, 1, 5, 2, 6];
// The numbers are the ones of the Sibelius keypad: 1 is a thirty-second note, 6 is a whole note.
var LEN = { 1: 12, 2: 24, 3: 48, 4: 96, 5: 192, 6: 384 }, LNAME = { 12: "thirty-second", 24: "sixteenth", 48: "eighth", 96: "quarter", 192: "half", 384: "whole" };
var clone = function (x) { return JSON.parse(JSON.stringify(x)); }, mod = function (a, n) { return ((a % n) + n) % n; }, clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };

// ---- Instruments: [id, name, group, clefs, sound, MIDI number, lowest, highest, how the written note differs: [steps, half steps, fifths]]
var INSTRUMENTS = [
  ["piano", "Piano", "Keyboards", ["treble", "bass"], "piano", 0, 21, 108], ["epiano", "Electric piano", "Keyboards", ["treble", "bass"], "epiano", 4, 28, 103], ["organ", "Organ", "Keyboards", ["treble", "bass"], "organ", 19, 36, 96], ["harpsi", "Harpsichord", "Keyboards", ["treble", "bass"], "harpsi", 6, 29, 89], ["bells", "Bells", "Keyboards", ["treble"], "bells", 14, 60, 96], ["marimba", "Marimba", "Keyboards", ["treble"], "marimba", 12, 45, 96],
  ["voice", "Voice", "Singers", ["treble"], "voice", 52, 48, 84], ["soprano", "Soprano", "Singers", ["treble"], "voice", 52, 59, 84], ["alto", "Alto", "Singers", ["treble"], "voice", 52, 53, 77], ["tenor", "Tenor", "Singers", ["treble8"], "voice", 52, 47, 69], ["bassv", "Bass voice", "Singers", ["bass"], "voice", 52, 40, 64],
  ["guitar", "Guitar", "Plucked strings", ["treble"], "guitar", 24, 40, 84, [7, 12, 0]], ["eguitar", "Electric guitar", "Plucked strings", ["treble"], "eguitar", 27, 40, 88, [7, 12, 0]], ["bassg", "Bass guitar", "Plucked strings", ["bass"], "bass", 33, 28, 67, [7, 12, 0]], ["ukulele", "Ukulele", "Plucked strings", ["treble"], "guitar", 24, 60, 81], ["harp", "Harp", "Plucked strings", ["treble", "bass"], "harp", 46, 24, 103],
  ["violin", "Violin", "Bowed strings", ["treble"], "violin", 40, 55, 100], ["viola", "Viola", "Bowed strings", ["alto"], "violin", 41, 48, 91], ["cello", "Cello", "Bowed strings", ["bass"], "violin", 42, 36, 76], ["dbass", "Double bass", "Bowed strings", ["bass"], "violin", 43, 28, 60, [7, 12, 0]], ["strings", "String section", "Bowed strings", ["treble"], "strings", 48, 36, 96],
  ["piccolo", "Piccolo", "Woodwinds", ["treble"], "flute", 72, 74, 108, [-7, -12, 0]], ["flute", "Flute", "Woodwinds", ["treble"], "flute", 73, 60, 96], ["recorder", "Recorder", "Woodwinds", ["treble"], "flute", 74, 72, 98, [-7, -12, 0]], ["oboe", "Oboe", "Woodwinds", ["treble"], "oboe", 68, 58, 91], ["clarinet", "Clarinet in B flat", "Woodwinds", ["treble"], "clarinet", 71, 50, 91, [1, 2, 2]], ["bassoon", "Bassoon", "Woodwinds", ["bass"], "oboe", 70, 34, 75],
  ["asax", "Alto saxophone", "Woodwinds", ["treble"], "sax", 65, 49, 81, [5, 9, 3]], ["tsax", "Tenor saxophone", "Woodwinds", ["treble"], "sax", 66, 44, 76, [8, 14, 2]], ["bsax", "Baritone saxophone", "Woodwinds", ["treble"], "sax", 67, 36, 69, [12, 21, 3]],
  ["trumpet", "Trumpet in B flat", "Brass", ["treble"], "trumpet", 56, 52, 84, [1, 2, 2]], ["horn", "Horn in F", "Brass", ["treble"], "horn", 60, 34, 77, [4, 7, 1]], ["trombone", "Trombone", "Brass", ["bass"], "trombone", 57, 40, 74], ["tuba", "Tuba", "Brass", ["bass"], "horn", 58, 26, 65]
].map(function (x) { return { id: x[0], name: x[1], group: x[2], clefs: x[3], sound: x[4], program: x[5], low: x[6], high: x[7], tr: x[8] || [0, 0, 0] }; });
var INST = {}; INSTRUMENTS.forEach(function (i) { INST[i.id] = i; });
// Clefs: the step (octave times 7 plus step) on the middle line.
var CLEFS = { treble: { name: "Treble clef", mid: 34 }, treble8: { name: "Treble clef, sounding an octave lower", mid: 27 }, bass: { name: "Bass clef", mid: 22 }, bass8: { name: "Bass clef, sounding an octave lower", mid: 15 }, alto: { name: "Alto clef", mid: 28 }, tenor: { name: "Tenor clef", mid: 26 } };
// Marks: [id, name, in words after the note]
var MARKS = [["staccato", "Staccato, short"], ["tenuto", "Tenuto, held"], ["accent", "Accent, louder"], ["marcato", "Marcato, strong accent"], ["fermata", "Fermata, hold it"], ["trill", "Trill"], ["mordent", "Mordent"], ["turn", "Turn"], ["down", "Down bow"], ["up", "Up bow"], ["breath", "Breath after it"]];
var DYN = [["ppp", "ppp, as soft as possible", 26], ["pp", "pp, very soft", 38], ["p", "p, soft", 50], ["mp", "mp, medium soft", 63], ["mf", "mf, medium loud", 77], ["f", "f, loud", 92], ["ff", "ff, very loud", 108], ["fff", "fff, as loud as possible", 122], ["sfz", "sfz, a sudden accent", 110], ["fp", "fp, loud, then soft at once", 92]];
var DSAY = { ppp: "triple piano", pp: "pianissimo", p: "piano", mp: "mezzo piano", mf: "mezzo forte", f: "forte", ff: "fortissimo", fff: "triple forte", sfz: "sforzando", fp: "forte piano" };
var JUMPS = [["segno", "Segno sign: D.S. comes back here"], ["coda", "The coda starts here"], ["tocoda", "To coda, at the end of this bar"], ["fine", "Fine: the piece ends after this bar, the last time"], ["dc", "D.C.: from the beginning"], ["dcf", "D.C. al Fine: from the beginning to Fine"], ["dcc", "D.C. al Coda: from the beginning, then the coda"], ["ds", "D.S.: from the segno sign"], ["dsf", "D.S. al Fine: from the segno to Fine"], ["dsc", "D.S. al Coda: from the segno, then the coda"]];
var METERS = [[4, 4], [3, 4], [2, 4], [6, 8], [2, 2], [5, 4], [6, 4], [3, 8], [9, 8], [12, 8], [7, 8], [5, 8], [7, 4], [3, 2]];

// ---- Notes
var midi = function (n) { return (n.o + 1) * 12 + SEMI[n.s] + n.a; }, pos = function (n) { return n.o * 7 + n.s; };
function at(p, a) { return { s: mod(p, 7), o: Math.floor(p / 7), a: a || 0 }; }
function keyAlter(k, s) { var i = SHARPS.indexOf(s); return k > 0 ? (i < k ? 1 : 0) : (6 - i < -k ? -1 : 0); }
function spell(m, k) { var best = null; for (var p = Math.floor(m / 12) * 7 - 9; p < Math.floor(m / 12) * 7 + 3; p++) { var n = at(p, 0), a = m - midi(n); if (Math.abs(a) > 1) continue; n.a = a; var cost = a === keyAlter(k, n.s) ? 0 : a === 0 ? 1 : (a > 0) === (k >= 0) ? 2 : 3; if (!best || cost < best.c) best = { c: cost, n: n }; } return best.n; }
// Moves a note by so many steps and half steps, and keeps its right name: a third stays a third.
function shift(n, steps, semis, k) { var r = at(pos(n) + steps, 0); r.a = midi(n) + semis - midi(r); if (Math.abs(r.a) > 2 || (r.o < 0 && midi(n) + semis >= 12)) r = spell(midi(n) + semis, k || 0); return r; }
var ACC = { "-2": " double flat", "-1": " flat", 0: "", 1: " sharp", 2: " double sharp" };
var noteName = function (n, oct) { return STEPS[n.s] + ACC[n.a] + (oct === false ? "" : " " + n.o); };
var MAJOR = ["C flat", "G flat", "D flat", "A flat", "E flat", "B flat", "F", "C", "G", "D", "A", "E", "B", "F sharp", "C sharp"], MINOR = ["A flat", "E flat", "B flat", "F", "C", "G", "D", "A", "E", "B", "F sharp", "C sharp", "G sharp", "D sharp", "A sharp"];
var keyName = function (k) { return k[1] === "minor" ? MINOR[k[0] + 7] + " minor" : MAJOR[k[0] + 7] + " major"; };
var keyLong = function (k) { var n = Math.abs(k[0]); return keyName(k) + ", " + (n ? n + " " + (k[0] > 0 ? "sharp" : "flat") + (n > 1 ? "s" : "") : "no sharps or flats"); };

// ---- Lengths
function full(x) { return x.b * (2 - Math.pow(0.5, x.d || 0)); }
function dur(x) { return x.t ? full(x) * 2 / 3 : full(x); }
function lenName(b, d, t) { return (t ? "triplet " : "") + (d === 2 ? "double dotted " : d ? "dotted " : "") + LNAME[b]; }
var barLen = function (m) { return m[0] * 384 / m[1]; };
var compound = function (m) { return m[1] >= 8 && m[0] > 3 && m[0] % 3 === 0; };
var beatOf = function (m) { return compound(m) ? 3 * 384 / m[1] : 384 / m[1]; };
function rest(b, d, t) { return { b: b, d: d || 0, t: t || 0, n: [] }; }
// Rests that fill a hole, so that the beats stay easy to see.
function rests(from, to, m, t) {
  var out = [], p = from, beat = beatOf(m), f = t ? 2 / 3 : 1;
  while (to - p > 0.01) {
    var left = to - p, done = false;
    if (!t && compound(m) && p % beat === 0 && left >= beat) { out.push(rest(beat * 2 / 3, 1)); p += beat; continue; }
    for (var b = 384; b >= 12 && !done; b /= 2) if (b * f <= left + 0.01 && (t || p % b === 0) && !(compound(m) && !t && b >= beat)) { out.push(rest(b, 0, t)); p += b * f; done = true; }
    if (!done) { for (b = 384; b >= 12 && !done; b /= 2) if (b <= left) { out.push(rest(b)); p += b; done = true; } if (!done) break; }
  }
  return out;
}
// The written lengths that make up so many ticks: [[base, dots], ...]
function pieces(n) { var out = []; while (n >= 12) { var best = null; for (var b = 384; b >= 12; b /= 2) for (var d = b >= 24 ? 1 : 0; d >= 0; d--) { var x = b * (d ? 1.5 : 1); if (x <= n && (!best || x > best[2])) best = [b, d, x]; } out.push([best[0], best[1]]); n -= best[2]; } return out; }

// ---- A new score
function staffOf(id, clef, name, bars) { return { inst: id, name: name, clef: clef, vol: 80, mute: false, solo: false, brace: false, bars: Array.from({ length: bars }, function () { return [[], []]; }) }; }
function addInstrument(S, id, where) {
  var I = INST[id], n = S.bars.length, same = S.staves.filter(function (s) { return s.inst === id && !s.second; }).length, name = I.name + (same ? " " + (same + 1) : ""), list = I.clefs.map(function (c, i) { return staffOf(id, c, I.clefs.length > 1 ? name + (i ? ", left hand" : ", right hand") : name, n); });
  if (list.length > 1) { list[0].brace = true; list[1].second = true; } S.staves.splice.apply(S.staves, [where === undefined ? S.staves.length : where, 0].concat(list)); return list.length;
}
function create(o) {
  var S = { title: o.title || "", composer: o.composer || "", tempo: o.tempo || 100, swing: false, bars: Array.from({ length: o.bars || 8 }, function () { return {}; }), staves: [] };
  S.bars[0].m = o.meter || [4, 4]; S.bars[0].k = o.key || [0, "major"]; if (o.pickup) S.bars[0].len = o.pickup; (o.inst || ["piano"]).forEach(function (i) { addInstrument(S, i); }); return S;
}
// Time, key, start and length of every bar.
function info(S) { var m = [4, 4], k = [0, "major"], t = 0; return S.bars.map(function (b) { m = b.m || m; k = b.k || k; var r = { m: m, k: k, t: t, len: b.len || barLen(m) }; t += r.len; return r; }); }
function addBar(S, where) { where = where === undefined ? S.bars.length : where; S.bars.splice(where, 0, {}); S.staves.forEach(function (s) { s.bars.splice(where, 0, [[], []]); }); }
// Takes bars away. The time and key that they brought stay with the music that follows.
function cutBars(S, from, n) {
  n = Math.min(n, S.bars.length - 1); if (n < 1) return 0; var I = info(S), next = S.bars[from + n];
  if (next) { if (!next.m) next.m = I[from + n].m; if (!next.k) next.k = I[from + n].k; }
  S.bars.splice(from, n); S.staves.forEach(function (s) { s.bars.splice(from, n); }); tidyMarks(S); return n;
}
// A time or key that is the same as the one before is not written again.
function tidyMarks(S) { var m = null, k = null; S.bars.forEach(function (b, i) { if (!i) { b.m = b.m || [4, 4]; b.k = b.k || [0, "major"]; } if (b.m) { if (m && b.m[0] === m[0] && b.m[1] === m[1]) delete b.m; else m = b.m; } if (b.k) { if (k && b.k[0] === k[0] && b.k[1] === k[1]) delete b.k; else k = b.k; } }); }

// ---- Going through a score. A place: { st: staff, v: voice, bar, i: which one in the bar }
var EMPTY = { b: 0, d: 0, t: 0, n: [], whole: true };
function items(S, p, bar) { var l = S.staves[p.st].bars[bar === undefined ? p.bar : bar][p.v]; return l.length ? l : [EMPTY]; }
var item = function (S, p) { var l = items(S, p); return l[Math.min(p.i, l.length - 1)]; };
function tickOf(S, p) { var l = items(S, p), t = 0; for (var i = 0; i < p.i && i < l.length; i++) t += dur(l[i]); return Math.round(t); }
function length(S, p, x) { return x.whole ? info(S)[p.bar].len : dur(x); }
// The place where a moment of a bar falls: what sounds then.
function find(S, st, v, bar, tick) { var l = items(S, { st: st, v: v }, bar), t = 0, i = 0; while (i < l.length - 1 && t + dur(l[i]) <= tick + 0.01) t += dur(l[i++]); return { st: st, v: v, bar: bar, i: i }; }
function findAbs(S, st, v, t) { var I = info(S), b = 0; while (b < I.length - 1 && I[b + 1].t <= t + 0.01) b++; return find(S, st, v, b, t - I[b].t); }
function step(S, p, by) { var l = items(S, p), q = { st: p.st, v: p.v, bar: p.bar, i: p.i + by }; if (q.i < 0) { if (!p.bar) return null; q.bar--; q.i = items(S, q).length - 1; } else if (q.i >= l.length) { if (p.bar >= S.bars.length - 1) return null; q.bar++; q.i = 0; } return q; }
function lastNote(S, p, own) { var q = own ? p : step(S, p, -1), n = 0; while (q && n++ < 400) { var x = item(S, q); if (x.n.length) return x; q = step(S, q, -1); } return null; }

// ---- Writing
function group(l, i) { var g = l[i].t, a = i, b = i; if (!g) return null; while (a > 0 && l[a - 1].t === g) a--; while (b < l.length - 1 && l[b + 1].t === g) b++; return [a, b]; }
var newGroup = function (l) { return l.reduce(function (m, x) { return Math.max(m, x.t || 0); }, 0) + 1; };
// Puts new things between two moments of one bar. What was there goes; holes are filled with rests.
function splice(S, st, v, bar, from, to, add) {
  var I = info(S)[bar], l = S.staves[st].bars[bar][v], out = [], t = 0, done = false, end = 0;
  var hole = function (a, b) { if (b - a > 0.01) out = out.concat(rests(a, b, I.m)); }, put = function () { if (done) return; done = true; hole(end, from); out = out.concat(add); end = to; };
  for (var i = 0; i < l.length; i++) {
    var g = group(l, i), last = g ? g[1] : i, d = 0; for (var j = i; j <= last; j++) d += dur(l[j]); d = Math.round(d);
    if (t + d <= from) { hole(end, t); out = out.concat(l.slice(i, last + 1)); end = t + d; } else if (t >= to) { put(); hole(end, t); out = out.concat(l.slice(i, last + 1)); end = t + d; } else if (t + d > to) put();
    t += d; i = last;
  }
  put(); hole(end, I.len); S.staves[st].bars[bar][v] = out;
}
// Writes one note, chord or rest at a moment. Too long for the bar: it goes on in the next bar, with a tie. Gives the place of its last part, or null.
function write(S, st, v, bar, tick, x) {
  var l = S.staves[st].bars[bar][v], w = find(S, st, v, bar, tick), here = l[w.i], base = { b: x.b, d: x.d || 0 };
  if (here && here.t && Math.abs(tickOf(S, w) - tick) < 0.6) {   // inside a triplet
    var g = group(l, w.i), room = 0, j; for (j = w.i; j <= g[1]; j++) room += dur(l[j]); var need = full(base) * 2 / 3; if (need > room + 0.01) return null;
    var gone = 0; j = w.i; while (gone < need - 0.01) gone += dur(l[j++]);
    var y = clone(x); y.t = here.t; y.d = base.d; l.splice.apply(l, [w.i, j - w.i, y].concat(rests(0, gone - need, [4, 4], here.t))); return w;
  }
  var need2 = full(base), first = true, place = null, src = clone(x); src.t = 0;
  while (need2 > 0.01) {
    if (bar >= S.bars.length) { if (S.bars.length >= 999) return place; addBar(S); }
    var L = info(S)[bar].len, now = Math.min(need2, L - tick), whole = first && now === need2, parts = whole ? [[x.b, x.d || 0]] : pieces(now), list = parts.map(function (p, k) {
      var y = first && !k ? clone(src) : { n: clone(src.n) }, final = need2 - now < 0.01 && k === parts.length - 1; y.b = p[0]; y.d = p[1]; y.t = 0; if (!final) y.n.forEach(function (n) { n.l = 1; }); return y; });
    // The end of a slur belongs to the last part.
    splice(S, st, v, bar, tick, tick + now, list); place = find(S, st, v, bar, tick + now - full({ b: list[list.length - 1].b, d: list[list.length - 1].d })); place.first = place.first || null; need2 -= now; first = false; bar++; tick = 0;
  }
  return place;
}
function writeAt(S, p, x) { return write(S, p.st, p.v, p.bar, tickOf(S, p), x); }
// Turns the note here into the first of three in the time of two.
function triplet(S, p) {
  var x = item(S, p), l = S.staves[p.st].bars[p.bar][p.v]; if (x.t) { var g = group(l, p.i), t0 = tickOf(S, { st: p.st, v: p.v, bar: p.bar, i: g[0] }), total = 0; for (var i = g[0]; i <= g[1]; i++) total += dur(l[i]); var keep = clone(l[g[0]]); keep.t = 0; splice(S, p.st, p.v, p.bar, t0, t0 + Math.round(total), [Object.assign(keep, { d: 0 })].concat(rests(t0 + keep.b, t0 + Math.round(total), info(S)[p.bar].m))); return { off: true, p: find(S, p.st, p.v, p.bar, t0) }; }
  if (x.whole || x.d || x.b < 24) return null; var t = tickOf(S, p), len = info(S)[p.bar].len; if (t + 2 * x.b > len) return null; var id = newGroup(l), a = clone(x); a.t = id; splice(S, p.st, p.v, p.bar, t, t + 2 * x.b, [a, rest(x.b, 0, id), rest(x.b, 0, id)]); return { p: find(S, p.st, p.v, p.bar, t) };
}
function erase(S, p, ni) {
  var x = item(S, p); if (x.whole) return false; if (ni >= 0 && x.n.length > 1) { x.n.splice(ni, 1); return true; } if (!x.n.length) { x = null; } else { x.n = []; delete x.ar; delete x.ly; delete x.ss; delete x.se; }
  var l = S.staves[p.st].bars[p.bar][p.v]; if (l.every(function (y) { return !y.n.length && !y.tx && !y.ch && !y.dy && !y.hs && !y.he; })) { S.staves[p.st].bars[p.bar][p.v] = []; return true; } return !!x;
}
// Ties only stay where the same note follows. Slurs and hairpins need a start and an end.
function mend(S) {
  if (S.bars[0].tp) { S.tempo = S.bars[0].tp; delete S.bars[0].tp; }   // the first bar has the tempo of the score
  S.bars.forEach(function (b) { if (b.re) delete b.bl; });   // the repeat sign is the bar line
  S.staves.forEach(function (s, st) { for (var v = 0; v < 2; v++) {
    var before = null, slur = null, hair = null; s.bars.forEach(function (b) { b[v].forEach(function (x) {
      if (before) before.n.forEach(function (n) { if (n.l && !x.n.some(function (m) { return midi(m) === midi(n); })) delete n.l; });
      if (x.se) { if (slur) slur = null; else delete x.se; } if (x.ss) { if (slur) delete x.ss; else slur = x; } if (x.he) { if (hair) hair = null; else delete x.he; } if (x.hs) { if (hair) { delete hair.hs; } hair = x; }
      x.n.sort(function (a, c) { return midi(a) - midi(c) || pos(a) - pos(c); }); x.n = x.n.filter(function (n, k) { return !k || pos(n) !== pos(x.n[k - 1]) || n.a !== x.n[k - 1].a; }); before = x; });
      if (!b[v].length) { if (before) before.n.forEach(function (n) { delete n.l; }); before = null; } });
    if (before) before.n.forEach(function (n) { delete n.l; }); if (slur) delete slur.ss; if (hair) delete hair.hs;
  } });
}
// After the time changed: pours the music of these bars again into bars of the new length.
function reflow(S, from, to, m) {
  var I = info(S), T0 = I[from].t, end = to < S.bars.length ? I[to].t : I[I.length - 1].t + I[I.length - 1].len, old = S.staves.map(function (s, st) { return [0, 1].map(function (v) { return take(S, st, v, T0, end); }); }), len = end - T0;
  var used = 0; old.forEach(function (vs) { vs.forEach(function (l) { l.forEach(function (x) { used = Math.max(used, x.t + x.d); }); }); });
  var next = S.bars[to]; if (next) { next.m = next.m || I[to].m; } S.bars[from].m = m; delete S.bars[from].len; for (var b = from; b < to; b++) S.staves.forEach(function (s) { s.bars[b] = [[], []]; });
  var need = Math.max(to - from, Math.ceil(used / barLen(m))); while (to - from < need) { addBar(S, to); to++; }
  var lost = 0; old.forEach(function (vs, st) { vs.forEach(function (l, v) { lost += drop(S, st, v, info(S)[from].t, l); }); }); tidyMarks(S); return lost;
}

// ---- Copying: a piece of music is a list of { t: when, d: how long, x: the notes } and triplets together: { t, d, g: [three or so] }
function take(S, st, v, t0, t1) {
  var I = info(S), out = [];
  S.staves[st].bars.forEach(function (b, bar) { if (I[bar].t >= t1 || I[bar].t + I[bar].len <= t0) return; var t = I[bar].t, l = b[v]; for (var i = 0; i < l.length; i++) { var g = group(l, i), last = g ? g[1] : i, d = 0; for (var j = i; j <= last; j++) d += dur(l[j]); d = Math.round(d); if (t >= t0 - 0.01 && t < t1 - 0.01) { if (g) out.push({ t: t - t0, d: d, g: clone(l.slice(i, last + 1)) }); else if (l[i].n.length || l[i].tx || l[i].ch || l[i].dy || l[i].hs || l[i].he) out.push({ t: t - t0, d: d, x: clone(l[i]) }); } t += d; i = last; } });
  return out;
}
function clear(S, st, v, t0, t1) { info(S).forEach(function (I, bar) { var a = Math.max(0, t0 - I.t), b = Math.min(I.len, t1 - I.t); if (b > a && S.staves[st].bars[bar][v].length) { splice(S, st, v, bar, a, b, rests(a, b, I.m)); if (S.staves[st].bars[bar][v].every(function (x) { return !x.n.length && !x.tx && !x.ch && !x.dy && !x.hs && !x.he; })) S.staves[st].bars[bar][v] = []; } }); }
function drop(S, st, v, t0, list) {
  var lost = 0; list.forEach(function (y) {
    var t = t0 + y.t, I = info(S), e = I[I.length - 1]; while (e.t + e.len <= t && S.bars.length < 999) { addBar(S); I = info(S); e = I[I.length - 1]; } if (e.t + e.len <= t) { lost++; return; }
    var bar = 0; while (bar < I.length - 1 && I[bar + 1].t <= t) bar++; var a = t - I[bar].t;
    if (y.x) write(S, st, v, bar, a, y.x); else if (a + y.d > I[bar].len) lost++; else { var id = newGroup(S.staves[st].bars[bar][v]); splice(S, st, v, bar, a, a + y.d, y.g.map(function (x) { return Object.assign(clone(x), { t: id }); })); }
  }); return lost;
}
// A triplet is copied, cleared and written over as one thing, so a moment inside of one moves to its start or end.
function edgeOf(S, st, v, t, after) { var I = info(S), b = 0; while (b < I.length - 1 && I[b + 1].t <= t) b++; var l = S.staves[st].bars[b][v], at = I[b].t; for (var i = 0; i < l.length; i++) { var g = group(l, i), last = g ? g[1] : i, d = 0; for (var j = i; j <= last; j++) d += dur(l[j]); d = Math.round(d); if (g && t > at + 0.5 && t < at + d - 0.5) return after ? at + d : at; at += d; i = last; } return t; }
function wide(S, r) { var o = Object.assign({}, r), was; do { was = o.t0 + "," + o.t1; for (var st = r.s0; st <= r.s1; st++) for (var v = 0; v < 2; v++) { if (r.s0 === r.s1 && v !== r.v) continue; o.t0 = Math.min(o.t0, edgeOf(S, st, v, o.t0)); o.t1 = Math.max(o.t1, edgeOf(S, st, v, o.t1, true)); } } while (was !== o.t0 + "," + o.t1); return o; }
function copy(S, sel) { sel = wide(S, sel); var out = { len: sel.t1 - sel.t0, staves: [] }; for (var st = sel.s0; st <= sel.s1; st++) out.staves.push(sel.s0 === sel.s1 ? [take(S, st, sel.v, sel.t0, sel.t1)] : [take(S, st, 0, sel.t0, sel.t1), take(S, st, 1, sel.t0, sel.t1)]); return out; }
function paste(S, clip, st, v, t) {
  t = edgeOf(S, st, v, t);
  var lost = 0; clip.staves.forEach(function (vs, k) { if (st + k >= S.staves.length) { lost++; return; } var I = info(S), e = I[I.length - 1]; while (e.t + e.len < t + clip.len && S.bars.length < 999) { addBar(S); I = info(S); e = I[I.length - 1]; } vs.forEach(function (l, j) { var vv = vs.length === 1 ? v : j; clear(S, st + k, vv, t, t + clip.len); lost += drop(S, st + k, vv, t, l); }); }); return lost;
}
// Does something with every note or rest that starts inside a selection.
function each(S, sel, f) { var I = info(S); for (var st = sel.s0; st <= sel.s1; st++) for (var v = 0; v < 2; v++) { if (sel.s0 === sel.s1 && v !== sel.v) continue; I.forEach(function (J, bar) { if (J.t >= sel.t1 || J.t + J.len <= sel.t0) return; var t = J.t; S.staves[st].bars[bar][v].forEach(function (x, i) { if (t >= sel.t0 - 0.01 && t < sel.t1 - 0.01) f(x, { st: st, v: v, bar: bar, i: i }, J); t += dur(x); }); }); } }

// ---- What a letter means here: the key, and the sharps and flats that came before it in the bar
function letter(S, p, s, near, tick) {
  var I = info(S)[p.bar], from = near ? pos(near.n[near.n.length - 1]) : CLEFS[S.staves[p.st].clef].mid - 4, best = null; for (var q = from - 3; q <= from + 3; q++) if (mod(q, 7) === s) best = q; while (best > 61) best -= 7; while (best < 0) best += 7; var n = at(best, 0); n.a = accidentalAt(S, p, n, tick, I.k[0]); return n;
}
function accidentalAt(S, p, n, tick, k) {
  var a = keyAlter(k, n.s), when = -1; for (var v = 0; v < 2; v++) { var t = 0; S.staves[p.st].bars[p.bar][v].forEach(function (x) { if (t < tick - 0.01 && t >= when) x.n.forEach(function (m) { if (m.s === n.s && m.o === n.o) { a = m.a; when = t; } }); t += dur(x); }); } return a;
}
// Which notes of a bar get a sharp, flat or natural in front, in print. The answer: { "voice.item.note": true }
function accidentals(S, st, bar, k) {
  var out = {}, now = {}, list = [], tied = [{}, {}]; for (var v = 0; v < 2; v++) { var t = 0; S.staves[st].bars[bar][v].forEach(function (x, i) { list.push([t, v, i, x]); t += dur(x); }); if (bar) { var q = S.staves[st].bars[bar - 1][v], e = q[q.length - 1]; if (e) e.n.forEach(function (n) { if (n.l) tied[v][midi(n)] = 1; }); } }
  list.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).forEach(function (y) { y[3].n.forEach(function (n, j) { var id = n.s + "." + n.o, have = now[id] === undefined ? keyAlter(k, n.s) : now[id]; if (y[2] === 0 && tied[y[1]][midi(n)]) return; if (n.a !== have) { out[y[1] + "." + y[2] + "." + j] = true; now[id] = n.a; } }); }); return out;
}
// Notes with flags that belong to one beat are joined by beams.
function beams(l, m) {
  var out = [], cur = [], t = 0, beat = m[1] >= 8 && m[0] <= 3 ? barLen(m) : beatOf(m), slot = -1; l.forEach(function (x, i) { var s = Math.floor((t + 0.01) / beat), ok = x.n.length && x.b < Q; if (!ok || s !== slot) { if (cur.length > 1) out.push(cur); cur = []; } slot = s; if (ok) cur.push(i); t += dur(x); }); if (cur.length > 1) out.push(cur); return out;
}
// The score as the players read it: a clarinet in B flat sees its notes one step higher than they sound.
// A chord symbol, moved the same way as the notes: Am7 and C/E go along when the music goes to another key.
function shiftChord(c, steps, semis) { return c.replace(/^([A-G])(bb|b|##|#)?|\/([A-G])(bb|b|##|#)?$/g, function (all, x, xa, y, ya) { var a = xa || ya || "", n = shift({ s: STEPS.indexOf(x || y), o: 5, a: a[0] === "#" ? a.length : -a.length }, steps, semis, 0); if (Math.abs(n.a) > 1 || /^(B#|E#|Cb|Fb)$/.test(STEPS[n.s] + ["", "b", "", "#"][n.a + 2])) n = spell(midi(n), n.a > 0 ? 1 : -1); return (y ? "/" : "") + STEPS[n.s] + (n.a > 0 ? "#" : n.a < 0 ? "b" : ""); }); }
function written(S) {
  var W = clone(S); W.staves.forEach(function (s) { var tr = INST[s.inst].tr; s.keys = info(S).map(function (I) { var f = I.k[0] + tr[2]; return f > 7 ? f - 12 : f; }); if (!tr[1]) return; s.bars.forEach(function (b, bar) { var back = info(S)[bar].k[0] + tr[2] > 7 ? 1 : 0; b.forEach(function (l) { l.forEach(function (x) { if (x.ch) x.ch = shiftChord(x.ch, tr[0] + back, tr[1]); x.n = x.n.map(function (n) { var r = shift(n, tr[0] + back, tr[1], s.keys[bar]); if (n.l) r.l = 1; return r; }); }); }); }); }); return W;
}

// ---- In words
var and = function (l) { return l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]; };
var MSAY = { staccato: "staccato", tenuto: "tenuto", accent: "accent", marcato: "marcato", fermata: "fermata", trill: "trill", mordent: "mordent", turn: "turn", down: "down bow", up: "up bow", breath: "breath after it" };
function pitches(x) { return x.n.length > 1 ? x.n.map(function (n) { return noteName(n); }).join(", ") + ", chord" : noteName(x.n[0]); }
function extras(x) {
  var w = []; if (x.n.some(function (n) { return n.l; })) w.push("tied to the next"); if (x.ss) w.push("slur starts"); if (x.se) w.push("slur ends"); (x.ar || []).forEach(function (a) { w.push(MSAY[a]); }); if (x.dy) w.push(DSAY[x.dy]); if (x.hs) w.push(x.hs === "<" ? "getting louder" : "getting softer"); if (x.he) w.push("hairpin ends"); if (x.ch) w.push("chord symbol " + sayChord(x.ch)); if (x.tx) w.push("words: " + x.tx); (x.ly || []).forEach(function (t, i) { if (t) w.push((i ? "verse " + (i + 1) + ": " : "sung: ") + t.replace(/-$/, "")); }); return w;
}
function sayChord(c) { return c.replace(/([A-G])#/g, "$1 sharp ").replace(/([A-G])b/g, "$1 flat ").replace(/maj/g, " major ").replace(/dim/g, " diminished ").replace(/aug/g, " augmented ").replace(/sus/g, " suspended ").replace(/([A-G]|sharp |flat )m(?![a-z])/g, "$1 minor ").replace(/\//g, " over ").replace(/\s+/g, " ").trim(); }
function describe(x, detail) { if (x.whole) return "Empty bar"; var s = x.n.length ? pitches(x) + ", " + lenName(x.b, x.d, x.t) : lenName(x.b, x.d, x.t) + " rest"; s = s[0].toUpperCase() + s.slice(1); if (detail === "brief") return s; var e = extras(x); return s + (e.length ? ", " + e.join(", ") : ""); }
function beatText(t, m) { var b = beatOf(m), n = Math.floor((t + 0.01) / b), r = Math.round(t - n * b); return "beat " + (n + 1) + (r ? Math.abs(r - b / 2) < 1 ? " and a half" : ", a little after" : ""); }
function barText(B, I) {
  var w = []; if (B.rm) w.push("rehearsal mark " + B.rm); if (B.m) w.push(B.m[0] + " " + B.m[1] + " time"); if (B.k) w.push(keyName(B.k)); if (B.tp) w.push("tempo " + B.tp); if (B.tt) w.push(B.tt); if (B.rs) w.push("repeat starts"); if (B.v) w.push(B.v === 1 ? "first ending" : "second ending"); if (B.re) w.push("repeat ends"); if (B.bl) w.push(B.bl === "final" ? "final bar line" : "double bar line"); (B.nav || []).forEach(function (n) { w.push(JUMPS.filter(function (j) { return j[0] === n; })[0][1].split(":")[0]); }); if (B.len && B.len !== barLen(I.m)) w.push(B.len < barLen(I.m) ? "short bar" : "long bar"); return w;
}

// ---- The order in which the bars are played: repeats, first and second endings, D.C. and D.S.
function order(S) {
  var B = S.bars, out = [], i = 0, start = 0, pass = 1, jumped = null, guard = 0, has = function (b, n) { return b.nav && b.nav.indexOf(n) >= 0; }, where = function (n) { for (var j = 0; j < B.length; j++) if (has(B[j], n)) return j; return -1; };
  while (i < B.length && guard++ < 4000) {
    var b = B[i]; if (b.rs && start !== i) { start = i; pass = 1; }
    if (b.v && !jumped && b.v !== Math.min(2, pass)) { i++; continue; } if (b.v === 1 && jumped) { i++; continue; }
    out.push(i); if (jumped && has(b, "fine") && /f$/.test(jumped)) break; if (jumped && has(b, "tocoda") && /.c$/.test(jumped) && jumped !== "dc" && where("coda") >= 0) { i = where("coda"); jumped = "over"; continue; }
    if (b.re && !jumped && pass < (b.re === true ? 2 : b.re)) { pass++; i = start; continue; } if (b.re) { start = i + 1; pass = 1; }
    if (!jumped) { var j = (b.nav || []).filter(function (n) { return /^d[cs]/.test(n); })[0]; if (j) { jumped = j; i = j[1] === "s" ? Math.max(0, where("segno")) : 0; continue; } } i++;
  }
  return out.length ? out : B.map(function (_b, k) { return k; });   // only second endings are left: straight through
}

// ---- Whatever is in a file, a score that comes out of here can be shown and played.
function tidy(S) {
  if (!S || typeof S !== "object" || !Array.isArray(S.bars) || !Array.isArray(S.staves)) return null; var str = function (x, n) { return typeof x === "string" ? x.replace(/[\u0000-\u001f]/g, " ").slice(0, n) : ""; }, num = function (x, a, b, d) { return typeof x === "number" && isFinite(x) ? clamp(Math.round(x), a, b) : d; };
  var o = { title: str(S.title, 100), composer: str(S.composer, 100), tempo: num(S.tempo, 20, 300, 100), swing: !!S.swing, bars: [], staves: [] };
  S.bars.slice(0, 999).forEach(function (b) {
    b = b || {}; var c = {}; if (Array.isArray(b.m) && [1, 2, 4, 8, 16].indexOf(b.m[1]) >= 0) c.m = [num(b.m[0], 1, 32, 4), b.m[1]]; if (Array.isArray(b.k)) c.k = [num(b.k[0], -7, 7, 0), b.k[1] === "minor" ? "minor" : "major"]; if (typeof b.len === "number" && b.len >= 12) c.len = Math.min(3072, Math.round(b.len / 12) * 12);
    if (b.rs) c.rs = true; if (b.re) c.re = typeof b.re === "number" ? num(b.re, 2, 9, 2) : 2; if (b.v === 1 || b.v === 2) c.v = b.v; if (b.bl === "double" || b.bl === "final") c.bl = b.bl; if (b.rm) c.rm = str(b.rm, 12); if (b.tp) c.tp = num(b.tp, 20, 300, 100); if (b.tt) c.tt = str(b.tt, 60); if (Array.isArray(b.nav)) { c.nav = JUMPS.map(function (j) { return j[0]; }).filter(function (j) { return b.nav.indexOf(j) >= 0; }); if (!c.nav.length) delete c.nav; } o.bars.push(c);
  });
  if (!o.bars.length) o.bars.push({}); tidyMarks(o); var I = info(o);
  S.staves.slice(0, 40).forEach(function (s) {
    if (!s || !Array.isArray(s.bars)) return; var id = INST[s.inst] ? s.inst : "piano", r = { inst: id, name: str(s.name, 60) || INST[id].name, clef: CLEFS[s.clef] ? s.clef : "treble", vol: num(s.vol, 0, 120, 80), mute: !!s.mute, solo: !!s.solo, brace: !!s.brace, bars: [] }; if (s.second) r.second = true; o.staves.push(r);
    I.forEach(function (J, bar) { r.bars.push([0, 1].map(function (v) {
      var l = s.bars[bar] && Array.isArray(s.bars[bar][v]) ? s.bars[bar][v] : [], total = 0; l = l.map(tidyItem).filter(Boolean); for (var i = 0; i < l.length; i++) { var g = group(l, i); if (g) { var d = 0; for (var j = g[0]; j <= g[1]; j++) d += dur(l[j]); if (Math.abs(d / 12 - Math.round(d / 12)) > 0.01) for (j = g[0]; j <= g[1]; j++) l[j].t = 0; i = g[1]; } }
      l.forEach(function (x) { total += dur(x); }); if (l.length && Math.abs(total - J.len) > 0.5) { var keep = []; total = 0; l.every(function (x) { if (x.t || total + dur(x) > J.len) return false; keep.push(x); total += dur(x); return true; }); l = keep.concat(rests(total, J.len, J.m)); } return l; })); });
  });
  if (!o.staves.length) addInstrument(o, "piano"); o.staves[o.staves.length - 1].brace = false; mend(o); return o;
}
function tidyItem(x) {
  if (!x || !LNAME[x.b]) return null; var s = function (t, n) { return typeof t === "string" ? t.replace(/[\u0000-\u001f]/g, " ").slice(0, n) : ""; }, y = { b: x.b, d: clamp(Math.round(x.d) || 0, 0, x.b >= 48 ? 2 : x.b >= 24 ? 1 : 0), t: x.t > 0 ? Math.round(x.t) : 0, n: [] }, have = {};
  (Array.isArray(x.n) ? x.n : []).slice(0, 12).forEach(function (n) { if (!n || !(n.s >= 0 && n.s < 7 && n.o >= 0 && n.o <= 9)) return; var m = { s: Math.round(n.s) % 7, o: Math.round(n.o), a: clamp(Math.round(n.a) || 0, -2, 2) }; if (n.l) m.l = 1; if (!have[pos(m) + "." + m.a]) { have[pos(m) + "." + m.a] = 1; y.n.push(m); } });
  if (Array.isArray(x.ar)) { y.ar = MARKS.map(function (a) { return a[0]; }).filter(function (a) { return x.ar.indexOf(a) >= 0; }); if (!y.ar.length) delete y.ar; } if (DSAY[x.dy]) y.dy = x.dy; if (x.tx) y.tx = s(x.tx, 80); if (x.ch) y.ch = s(x.ch, 20); if (Array.isArray(x.ly)) { y.ly = x.ly.slice(0, 4).map(function (t) { return s(t, 40); }); if (!y.ly.some(Boolean)) delete y.ly; } if (x.ss) y.ss = 1; if (x.se) y.se = 1; if (x.hs === "<" || x.hs === ">") y.hs = x.hs; if (x.he) y.he = 1; return y;
}
return { Q: Q, STEPS: STEPS, LEN: LEN, LNAME: LNAME, INSTRUMENTS: INSTRUMENTS, INST: INST, CLEFS: CLEFS, MARKS: MARKS, DYN: DYN, DSAY: DSAY, JUMPS: JUMPS, METERS: METERS, clone: clone, mod: mod, clamp: clamp, midi: midi, pos: pos, at: at, keyAlter: keyAlter, spell: spell, shift: shift, shiftChord: shiftChord, wide: wide, noteName: noteName, keyName: keyName, keyLong: keyLong,
  full: full, dur: dur, lenName: lenName, barLen: barLen, compound: compound, beatOf: beatOf, rests: rests, pieces: pieces, create: create, addInstrument: addInstrument, info: info, addBar: addBar, cutBars: cutBars, tidyMarks: tidyMarks, items: items, item: item, tickOf: tickOf, length: length, find: find, findAbs: findAbs, step: step, lastNote: lastNote, group: group, splice: splice, write: write, writeAt: writeAt, triplet: triplet, erase: erase, mend: mend, reflow: reflow,
  copy: copy, paste: paste, clear: clear, each: each, letter: letter, accidentals: accidentals, beams: beams, written: written, and: and, extras: extras, sayChord: sayChord, describe: describe, beatText: beatText, barText: barText, order: order, tidy: tidy };
})();
if (typeof module !== "undefined") module.exports = SBM;
