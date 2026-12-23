#!/usr/bin/env node
// Pricing backtest on the FICTIONAL SAMPLE market (tests/founder/desk-sample.mjs): the Live Pricing Desk's recommended net price vs the
// price a well-priced villa achieved, by lead time (MAPE, median bias, share of nights inside the low–high band). Local tool; no data sent.
//   node scripts/pricing-backtest.mjs [--desk path/to/desk.js] [--crowd 0.3] [--no-arrivals] [--classic] [--set '{"model":{"trim":false}}']
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { world, backtest } from '../tests/founder/desk-sample.mjs';
const require = createRequire(import.meta.url), a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : null; };
const D = require(resolve(opt('desk') || new URL('../founder/desk.js', import.meta.url).pathname));
const W = world({ crowd: opt('crowd') != null ? Number(opt('crowd')) : 0.3 });
const t0 = Date.now(), r = backtest(D, W, { arrivals: !a.includes('--no-arrivals'), desk: Object.assign(a.includes('--classic') ? { mode: 'classic' } : {}, JSON.parse(opt('set') || '{}')) });
console.log('SAMPLE backtest (fictional market, crowd effect ' + W.crowd + ', ' + (a.includes('--classic') ? 'classic' : 'fill') + ' mode' + (opt('set') ? ', settings ' + opt('set') : '') + (a.includes('--no-arrivals') ? ', no arrivals signal' : '') + ', ' + Math.round((Date.now() - t0) / 1000) + ' s)');
Object.entries(r.summary).forEach(([k, s]) => console.log(k.padEnd(8) + ' n=' + String(s.n).padEnd(4) + ' MAPE ' + String(s.mape).padStart(5) + '%  bias ' + String(s.bias).padStart(6) + '%  in band ' + String(s.coverage).padStart(3) + '%  band width ' + s.width + '%'));
