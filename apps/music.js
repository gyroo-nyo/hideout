// What Music plays, and play, pause and skip. Only a tap on play or a focus playlist may open Music.
function run([action, name]) {
  const Music = Application('Music');
  if (!Music.running() && action !== 'toggle' && action !== 'list') return JSON.stringify({ open: false });
  if (action === 'toggle') Music.playpause();
  if (action === 'pause') Music.pause();
  if (action === 'next') Music.nextTrack();
  if (action === 'back') Music.backTrack();
  if (action === 'list') Music.userPlaylists.byName(name).play();
  if (action && action !== 'look') delay(0.4);
  const out = { open: true, playing: Music.playerState() === 'playing', title: '', artist: '', lists: [] };
  try { const t = Music.currentTrack; out.title = t.name(); out.artist = t.artist(); } catch (e) { /* nothing chosen, or a stream without a name */ }
  try { out.lists = Music.userPlaylists.name().slice(0, 60); } catch (e) { /* no playlists */ }
  return JSON.stringify(out);
}
