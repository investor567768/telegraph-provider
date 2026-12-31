import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { sensor } from '../lib/sensor.js';

const off = { get: async () => { throw new Error('offline'); } }, ask = q => sensor(q, null, null, off), is = async (q, verdict, ...say) => { const r = await ask(q); assert.equal(r.verdict, verdict, `${q}\n${r.answer}`); for (const s of say) assert.match(r.answer, s, q); return r; };
test('still reporting?', async () => {
  await is('Sensor T-12 reports every 60 seconds. Its last message was at 14:02 and it is now 14:31. Is it live?', 'problem_found', /29 minutes old/);
  await is('Heartbeat every 10 minutes, last seen at 23:55, the current time is 00:01. Is it online?', 'looks_fine', /6 minutes old/);
  await is('Interval 5 minutes, last message 9 minutes ago. Is it live?', 'unclear', /late/);
  await is('The device timestamp is 3 hours behind the server. Is the data live?', 'problem_found', /clock is 3 hours behind/);
});
test('believable?', async () => {
  await is('This cold room sensor has read exactly 4.0°C for 9 hours. Can I trust it?', 'problem_found', /frozen/);
  await is('Is a sensor that reports 22.0, 22.0, 22.0 stuck?', 'unclear', /too few/);
  await is('Thermometer: 4.1, 4.0, 4.2, 38.5, 4.1, 4.0 °C. Is one of them faulty?', 'problem_found', /^There is a problem\. 38\.5°C does not fit/);
  await is('Pressure shows 101.2, 101.9, 102.6, 103.3, 104.0, 104.7 kPa. Is it drifting?', 'unclear', /drifting/);
  await is('Our humidity sensor reads 104%. Is that valid?', 'problem_found', /cannot be outside/); await is('A DS18B20 probe returns -127. Valid?', 'problem_found', /disconnected/);
  await is('A tank level sensor reads 85 cm, limits 0 to 200 cm. OK?', 'looks_fine', /inside/); // 85 is an error code only for temperature
});
test('a jump on a danger detector is never talked down', async () => { await is('Our gas detector read 12 ppm, 11 ppm, 13 ppm, then 400 ppm, then 12 ppm. Leak or noise?', 'problem_found', /Treat it as a real alarm/); });
test('range and calibration', async () => {
  await is('A furnace thermocouple went from 812 to 815 to 811 to 814 °C. Limits are 790 to 830 °C. Healthy?', 'looks_fine', /790 to 830/);
  await is('A flow sensor rated 5 to 50 L/min is reporting 62 L/min. Can it be used?', 'problem_found', /outside/); await is('The freezer sensor reads -12 °C and the allowed range is -25 to -18 °C. OK?', 'problem_found', /-12°C is outside the allowed -25 to -18°C/);
  await is('The probe reads 7.9°C while a certified reference thermometer reads 6.8°C. Its accuracy is ±0.5°C. In calibration?', 'problem_found', /1\.1°C above/);
  await is('Two thermometers in one room. Sensor A reads 19.2 °C and sensor B reads 23.7 °C, both accurate to ±0.5 °C. Which one is wrong?', 'unclear', /cannot show which/);
});
test('signature: worked out, and a changed message is caught', async () => {
  const p = '{"device":44,"temp":21.4}', s = createHmac('sha256', 's3cret-key').update(p).digest('hex'), q = b => `Payload ${b} signed with HMAC-SHA256 using key "s3cret-key", signature ${s}. Does it verify?`;
  await is(q(p), 'looks_fine', /signature is right/); await is(q(p.replace('21.4', '19.4')), 'problem_found', /does not match/); await is('Does a valid HMAC mean the reading is correct?', 'guidance', /^No\./);
});
test('a private device is never guessed about, and what is missing is named', async () => {
  await is('Is device 44 on this MQTT topic still reporting, are its readings within calibration range, and does the payload HMAC verify?', 'not_enough_data', /^This cannot be confirmed/, /time of the last message/);
  await is('Is the reading of 72.4 psi within its range of 0 to 100 psi and is it signed?', 'looks_fine', /Not checked: the signature/);
});
test('a public buoy, gauge and airport are read live', async () => {
  const now = Date.parse('2027-01-01T02:00:00Z'), via = text => ({ now, get: async () => ({ ok: true, text: async () => text }) }), t = m => new Date(now - m * 60000);
  const buoy = ['#YY  MM DD hh mm WDIR WSPD GST WVHT DPD APD MWD PRES ATMP WTMP DEWP VIS PTDY TIDE', '#yr mo dy hr mn degT m/s m/s m sec sec degT hPa degC degC degC nmi hPa ft', ...[20, 80, 140].map((m, i) => `2027 01 01 ${String(t(m).getUTCHours()).padStart(2, '0')} ${String(t(m).getUTCMinutes()).padStart(2, '0')} 270 5.0 6.0 1.2 6 5 90 1015.2 4.1 ${8.1 + i / 10} MM MM MM MM`)].join('\n');
  const b = await sensor('Is NOAA buoy 44013 still reporting water temperature?', null, null, via(buoy)); assert.equal(b.value, 8.1); assert.match(b.answer, /^Yes\. NOAA buoy 44013 last reported a water temperature of 8\.1°C at 2027-01-01 01:40 UTC/);
  const usgs = JSON.stringify({ value: { timeSeries: [{ sourceInfo: { siteName: 'A RIVER' }, variable: { variableCode: [{ value: '00065' }], variableDescription: 'Gage height, feet', unit: { unitCode: 'ft' } }, values: [{ value: [{ value: '3.10', dateTime: t(30).toISOString() }, { value: '-999999', dateTime: t(15).toISOString() }] }] }] } });
  const g = await sensor('Is USGS gauge 01646500 live?', null, null, via(usgs)); assert.equal(g.value, 3.1); assert.equal(g.unit, 'ft');
  const a = await sensor('Is the KJFK airport weather station reporting?', null, null, via(JSON.stringify([{ obsTime: t(400) / 1000, temp: 3 }]))); assert.match(a.answer, /^No\./); assert.equal((await ask('Is USGS gauge 01646500 live?')).verdict, 'unknown');
});
test('one reading against the ones before it, loop signals, lost messages and codes', async () => {
  await is('Is the river gauge reading of 3.42 m at 06:00 trustworthy when the previous readings were 1.10, 1.12, 1.11 m?', 'problem_found', /3\.42 m does not fit/, /real alarm/);
  await is('Is a reading of 21.3 C believable when the previous readings were 21.1, 21.4, 21.2 C?', 'looks_fine', /fits the others/);
  await is('Is the 4-20 mA pressure transmitter reading 3.5 mA valid?', 'problem_found', /fault signal/); await is('A LoRa node sent 24 of its expected 48 messages today. Is it healthy?', 'problem_found', /50%/);
  await is('The freezer probe alternates between -18.1 and 65535. What is happening?', 'problem_found', /65535 is not a real reading/); await is('Validate: metric=wind_speed, value=-3.2 m/s.', 'problem_found', /cannot be below zero/);
  await is('A humidity sensor in a dry warehouse reports 100% for 2 days. Is it faulty?', 'problem_found', /frozen/); await is('Battery at 5%, readings 21.0, 21.2, 20.9 C. Can I rely on them?', 'unclear', /battery is at 5%/);
});
