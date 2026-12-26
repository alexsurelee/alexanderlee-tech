import assert from 'node:assert/strict';
import test from 'node:test';
import { flight } from '../src/home/flight.ts';

test('the title lands centred on the header name at its width', () => {
  const title = { left: 300, top: 200, width: 400, height: 80 };
  const label = { left: 50, top: 20, width: 100, height: 30 };
  assert.equal(flight(title, label), 'translate(-400.000px, -205.000px) scale(0.25000)');
  assert.equal(flight(label, title), 'translate(400.000px, 205.000px) scale(4.00000)');
  assert.equal(flight(title, title), 'translate(0.000px, 0.000px) scale(1.00000)');
});
