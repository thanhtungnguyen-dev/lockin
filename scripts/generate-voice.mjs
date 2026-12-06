/**
 * Generates pre-recorded offline voice clips for every VI and EN line in src/lib/voice-scripts.ts.
 *
 *   python -m pip install --user edge-tts
 *   node scripts/generate-voice.mjs [--force] [--vi-voice vi-VN-HoaiMyNeural] [--en-voice en-US-JennyNeural]
 *
 * Output: public/voice/<id>.mp3 — bundled into dist/voice/ for 100% offline Electron playback.
 * Skips existing non-empty files unless --force is passed.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allVoiceLines } from '../src/lib/voice-scripts.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'voice');
const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const force = args.includes('--force');
const viVoice = argValue('--vi-voice', argValue('--voice', 'vi-VN-HoaiMyNeural'));
const enVoice = argValue('--en-voice', 'en-US-JennyNeural');
const edgeTts = argValue('--edge-tts', '');

mkdirSync(outDir, { recursive: true });

function edgeProsody(id, lang) {
  if (/chest_reward|rank_reward|perfect-|goal-|alldone/.test(id)) {
    return lang === 'vi' ? { rate: '-1%', pitch: '+5Hz' } : { rate: '+2%', pitch: '+4Hz' };
  }
  if (/streak_warning|pause_warning|strong-/.test(id)) {
    return lang === 'vi' ? { rate: '-8%', pitch: '-1Hz' } : { rate: '-6%', pitch: '-1Hz' };
  }
  return lang === 'vi' ? { rate: '-6%', pitch: '+2Hz' } : { rate: '-3%', pitch: '+1Hz' };
}

const viLines = allVoiceLines('vi').map((l) => ({ ...l, lang: 'vi', voice: viVoice, ...edgeProsody(l.id, 'vi') }));
const enLines = allVoiceLines('en').map((l) => ({ ...l, lang: 'en', voice: enVoice, ...edgeProsody(l.id, 'en') }));
const lines = [...viLines, ...enLines];
const validIds = new Set(lines.map((l) => l.id));

// --provider elevenlabs --force uses only build-time credentials. Bundled clips play locally.
const provider=argValue('--provider','edge');
const v3=provider==='elevenlabs';
if(v3 && (!process.env.ELEVENLABS_API_KEY || !process.env.ELEVENLABS_VOICE_ID_VI || !process.env.ELEVENLABS_VOICE_ID_EN)) {
  throw Error('ElevenLabs rendering requires ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID_VI / ELEVENLABS_VOICE_ID_EN.');
}
function tagged(line) {
  if(/streak_warning|strong-|pause_warning/.test(line.id)) return '[sigh] '+line.text;
  if(/chest_reward|rank_reward|perfect-|goal-|alldone/.test(line.id)) return '[excited] '+line.text+' [laughs]';
  if(/away-|drowsy-|posture-/.test(line.id)) return '[whispers] '+line.text;
  return '[cheerful] '+line.text;
}
let made = 0;
for (const line of lines) {
  const out = join(outDir, `${line.id}.mp3`);
  if (!force && existsSync(out) && statSync(out).size > 0) continue;

  if(v3) {
    const voice=process.env[line.lang==='vi'?'ELEVENLABS_VOICE_ID_VI':'ELEVENLABS_VOICE_ID_EN'];
    const response=await fetch('https://api.elevenlabs.io/v1/text-to-speech/'+encodeURIComponent(voice)+'?output_format=mp3_44100_128',{
      method:'POST', headers:{'xi-api-key':process.env.ELEVENLABS_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({text:tagged(line),model_id:'eleven_v3',language_code:line.lang}),
    });
    if(!response.ok) throw Error('ElevenLabs '+response.status+' for '+line.id);
    const bytes=Buffer.from(await response.arrayBuffer());
    if(!response.headers.get('content-type')?.includes('audio') || bytes.length<100) throw Error('Invalid audio for '+line.id);
    const temp=out+'.'+process.pid+'.partial';
    writeFileSync(temp,bytes); renameSync(temp,out); made++; continue;
  }
  const cmd = edgeTts || 'python';
  const cmdArgs = edgeTts
    ? ['--voice', line.voice, `--rate=${line.rate}`, `--pitch=${line.pitch}`, '--text', line.text, '--write-media', out]
    : ['-m', 'edge_tts', '--voice', line.voice, `--rate=${line.rate}`, `--pitch=${line.pitch}`, '--text', line.text, '--write-media', out];

  const res = spawnSync(cmd, cmdArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
  if (res.status !== 0) {
    console.error(`✗ ${line.id}: ${res.stderr?.toString() || res.error?.message}`);
    process.exitCode = 1;
    continue;
  }
  made += 1;
  console.log(`✓ ${line.id} (${line.lang})`);
}

// Remove clips whose line no longer exists so the bundle stays in sync.
for (const file of readdirSync(outDir)) {
  const id = file.replace(/\.mp3$/, '');
  if (file.endsWith('.mp3') && !validIds.has(id)) {
    rmSync(join(outDir, file));
    console.log(`– removed stale ${file}`);
  }
}

console.log(`\nDone: ${made} generated, ${lines.length} lines total (${viLines.length} VI + ${enLines.length} EN) → public/voice/`);
