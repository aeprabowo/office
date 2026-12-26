// Penampil gambar, video, dan audio.
import { h, icon, btn, guard, read, download, splitExt } from './core.js';
import { Win } from './wm.js';
import { KINDS, kindOf } from './types.js';

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4' };
async function render(box, name, src) {
  const k = kindOf({ kind: 'file', name });
  if (k === 'image') { const i = h('img', { src, alt: name, onclick: () => i.classList.toggle('full') }); box.append(h('div.media', null, i)); } else if (k === 'video') box.append(h('div.media', null, h('video', { src, controls: true, playsInline: true })));
  else if (k === 'audio') box.append(h('div.media', null, icon('music', 60), h('audio', { src, controls: true })));
}
export async function open(n) {
  const k = KINDS[kindOf(n)], win = new Win({ title: n.name, icon: k.icon, color: k.color, w: 860, h: 640, key: 'f' + n.id });
  const { node, blob } = await read(n.id, { open: true }), src = URL.createObjectURL(new Blob([blob], { type: MIME[splitExt(n.name)[1]] || '' }));
  const ubah = { image: 'foto', video: 'video' }[kindOf(n)];
  if (ubah) win.extra.append(h('button.b.bsmb', { type: 'button', title: `Ubah di Editor ${ubah}`, onclick: guard(async () => { await win.close(); await (await import('./apps.js')).openNode(n, ubah); }) }, icon('pencil', 16), h('span', null, 'Edit')));
  if (kindOf(n) === 'image') win.extra.append(btn('scan-text', 'Pindai / ambil teks', guard(async () => (await import('./pindai.js')).dariNode([n], true))));
  win.extra.append(btn('download', 'Unduh', () => download(blob, node.name)));
  try { await render(win.body.appendChild(h('div.vbody')), n.name, src); win.onclose = () => { URL.revokeObjectURL(src); return true; };
  } catch (e) { win.body.append(h('div.empty', null, icon('triangle-alert', 34), h('b', null, 'File tidak bisa ditampilkan'), h('p', null, 'Filenya mungkin rusak. Coba unduh.'))); console.error(e); }
}

