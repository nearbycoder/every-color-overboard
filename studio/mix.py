"""Cut, level and encode everything the game plays.

    python studio/mix.py <folder of takes>

Voice takes hold several lines; they are cut where a transcriber heard the
script's words, so a line that was misread shows up as a poor match. Loops are
joined with a crossfade and given a little run-in and run-out, because MP3
decoders disagree about where a file begins."""
import sys, json, re, subprocess, wave, difflib, os
import numpy as np
SRC, OUT, RATE = sys.argv[1], 'docs/play/audio', 48000
index = dict(effects={}, voice={}, music={}, ambience={})

def read(name):
    with wave.open(f'{SRC}/{name}.wav') as w:
        width, n = w.getsampwidth(), w.getnchannels(); raw = w.readframes(w.getnframes()); assert w.getframerate() == RATE
    if width == 2: a = np.frombuffer(raw, '<i2') / 32768
    elif width == 3: b = np.frombuffer(raw, 'u1').reshape(-1, 3).astype(np.int32); a = ((b[:, 0] << 8 | b[:, 1] << 16 | b[:, 2] << 24) >> 8) / 8388608
    else: a = np.frombuffer(raw, '<f4').astype(float)
    return a.reshape(-1, n)
def level(a):
    """Loudness, near enough to ITU-R BS.1770: K-weighted and gated."""
    m = a if a.ndim == 2 else a[:, None]; n = int(RATE * 0.4); f = np.fft.rfftfreq(n, 1 / RATE)
    k = (f / np.sqrt(f * f + 60 ** 2)) ** 2 * (1 + 0.585 * (f ** 2 / (f ** 2 + 1700 ** 2)))
    e = np.array([sum(np.mean(np.fft.irfft(np.fft.rfft(m[i:i + n, c]) * k, n) ** 2) for c in range(m.shape[1])) for i in range(0, max(1, len(m) - n + 1), n // 4) if len(m[i:i + n]) == n] or [np.sum(np.mean(m ** 2, 0))])
    e = e[e > 1e-7]; e = e[e > e.mean() * 0.1] if len(e) else np.array([1e-9]); return -0.691 + 10 * np.log10(e.mean())
def limit(a, ceiling=0.89):
    """Catch peaks with a short look-ahead instead of clipping them."""
    peak = np.abs(a).max(axis=1) if a.ndim == 2 else np.abs(a); over = np.maximum(1, peak / ceiling); n = 240
    if over.max() <= 1: return a
    pad = np.pad(over, n, mode='edge'); w = np.lib.stride_tricks.sliding_window_view(pad, 2 * n + 1).max(1); s = np.convolve(np.pad(w, n // 2, mode='edge'), np.hanning(n + 1) / np.hanning(n + 1).sum(), 'valid')[:len(w)]
    return a / (s[:, None] if a.ndim == 2 else s)
def write(name, a, rate='80k', mono=False):
    a = limit(a); a = a.mean(1) if mono and a.ndim == 2 else a; ch = 1 if a.ndim == 1 else a.shape[1]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', str(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, f'{OUT}/{name}.mp3'], input=a.astype('<f4').tobytes(), check=True); return f'{name}.mp3'
def edges(a, fi=0.004, fo=0.03):
    a = a.copy(); i, o = int(fi * RATE), min(len(a), int(fo * RATE)); r = np.linspace(0, 1, i); q = np.linspace(1, 0, o) ** 1.5
    a[:i] *= r[:, None] if a.ndim == 2 else r; a[-o:] *= q[:, None] if a.ndim == 2 else q; return a
def envelope(a, ms=8): n = int(RATE * ms / 1000); m = a.mean(1) if a.ndim == 2 else a; k = len(m) // n; return np.sqrt((m[:k * n].reshape(k, n) ** 2).mean(1)), n

# ---- Voices
norm = lambda w: re.sub(r"[^a-z0-9]", '', w.lower()); poor = []
script = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', "import{takes}from'./studio/script.mjs';console.log(JSON.stringify(takes()))"]))
count = {}
for take in script:
    who = take['who']; count[who] = count.get(who, 0) + 1; name = f'{who}{count[who]}'; a = read(name).mean(1); heard = json.load(open(f'{SRC}/{name}.words.json')); env, n = envelope(a); floor = max(np.percentile(env, 12) * 2.2, env.max() * 0.012)
    want = [(norm(w), i) for i, row in enumerate(take['rows']) for w in row['text'].replace('—', ' ').split() if norm(w)]; got = [norm(w[0]) for w in heard]
    spans = {}; hits = {}
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, [w for w, _ in want], got, autojunk=False).get_opcodes():
        if op in ('equal', 'replace'):
            for k in range(i2 - i1):
                j = j1 + min(j2 - j1 - 1, k)
                row = want[i1 + k][1]; s = spans.setdefault(row, [9e9, 0]); s[0] = min(s[0], heard[j][1]); s[1] = max(s[1], heard[j][2]); hits[row] = hits.get(row, 0) + (op == 'equal')
    order = sorted(spans)
    for q, row in enumerate(order):
        s, e = spans[row]; lo = spans[order[q - 1]][1] if q else 0; hi = spans[order[q + 1]][0] if q + 1 < len(order) else len(a) / RATE
        i, j = int(s * RATE / n), int(e * RATE / n); lo, hi = int(lo * RATE / n), min(len(env) - 1, int(hi * RATE / n)); gap = 14
        while i > lo and env[max(lo, i - gap):i].max(initial=0) > floor: i -= 1
        while j < hi and env[j:min(hi, j + gap)].max(initial=0) > floor: j += 1
        clip = a[max(0, i * n - int(0.04 * RATE)):j * n + int(0.12 * RATE)]; clip = clip * 10 ** ((-19 - level(clip)) / 20); id = take['rows'][row]['id']; total = sum(1 for _, r in want if r == row)
        index['voice'][id] = dict(file=write('v-' + id, edges(clip, 0.01, 0.06), '64k'), seconds=round(len(clip) / RATE, 2))
        if hits.get(row, 0) / total < 0.8: poor.append((id, f"{hits.get(row, 0)}/{total}", take['rows'][row]['text']))
print('voices', len(index['voice']), 'of', sum(len(t['rows']) for t in script), 'poor matches:', *poor, sep='\n  ')

# ---- Effects: separate sounds in one take
def split(name, plan):
    a = read(name); env, n = envelope(a, 10); on = env > max(env.max() * 0.018, np.percentile(env, 25) * 2.5); parts = []; i = 0; k = len(on); hole = 42
    while i < k:
        if on[i]:
            j = i
            while j < k and on[j:j + hole].any(): j += 1
            if (j - i) > 3: parts.append((i, j)); i = j
        i += 1
    print(name, len(parts), 'sounds:', ' '.join(f'{i / 100:.1f}-{j / 100:.1f}' for i, j in parts)); return a, n, parts
PLANS = json.load(open('studio/effects.json'))
for take, plan in PLANS.items():
    a, n, parts = split(take, plan)
    for name, spans, target, longest in plan:
        for q, (s, e) in enumerate(spans):
            env, m = envelope(a[int(s * RATE):int(e * RATE)], 5); first = int(np.argmax(env > env.max() * 0.05)) * m; c = a[int(s * RATE) + max(0, first - 240):int(min(e, s + first / RATE + longest) * RATE)].mean(1); c = c * 0.5 / np.abs(c).max() * 10 ** (target / 20)
            index['effects'].setdefault(name, []).append(write(f'e-{name}{q + 1}', edges(c, 0.002, min(0.25, len(c) / RATE * 0.4)), '64k'))

# ---- Music and air
def looped(name, seconds, fade, lufs, rate, kind, key):
    a = read(name); L, x = int(seconds * RATE), int(fade * RATE); assert len(a) >= L + x, name; r = np.sin(np.linspace(0, np.pi / 2, x))[:, None]; b = a[:L].copy(); b[:x] = b[:x] * r + a[L:L + x] * r[::-1]
    b *= 10 ** ((lufs - level(b)) / 20); c = np.concatenate([b[-int(0.12 * RATE):], b, b[:int(0.4 * RATE)]]); index[kind][key] = dict(file=write(('music-' if kind == 'music' else 'air-') + key, c, rate), seconds=L / RATE)
for key in ('alley', 'market', 'grand', 'lagoon'): looped('music-' + key, 32 * 4 * 60 / 90, 2.5, -20, '112k', 'music', key)
looped('music-carnival', 23 * 4 * 60 / 90, 2.5, -18, '112k', 'music', 'carnival')
f = read('music-finale'); f *= 10 ** ((-18 - level(f)) / 20); index['music']['finale'] = dict(file=write('music-finale', f, '128k'), seconds=len(f) / RATE, loop=False)
for key, s in (('canal', 54), ('market', 54), ('rain', 35)): looped('amb-' + key, s, 4.5, -27, '80k', 'ambience', key)
json.dump(index, open(f'{OUT}/index.json', 'w'), separators=(',', ':'))
print('total', round(sum(os.path.getsize(f'{OUT}/{x}') for x in os.listdir(OUT)) / 1e6, 2), 'MB')
