# FRAME

A local-first multitrack video editor. Use a recent desktop Chrome or Edge on HTTPS or localhost. With Node 22.12+ and npm, run **npm install**, then **npm run dev**. Use **npm test** for timeline tests and **npm run build** to produce the static dist directory. Serve it at the root of an HTTPS origin.

## First edit

The optional Highlands sequence fetches five landscape stills from images.unsplash.com on first launch and synthesizes a short WAV locally. Click the project name → New project for a blank sequence. Drop files into the library, then drag an asset onto a track. The + button inserts at the playhead. Use separate visual tracks for overlapping layers. Higher tracks draw on top. Click a track name to reorder, rename or delete an empty track.

Drag clip edges to trim. Click the ruler to seek. Space toggles playback, arrows step 1/30 s, S splits, Delete removes. Ctrl or Cmd with X/C/V/D cuts, copies, pastes or duplicates. Z with that modifier undoes; add Shift to redo. Project settings changes the ratio and name.

Select a clip to edit it. Set a transform keyframe, move the playhead and change scale, position, opacity or rotation to set the next one. Clip controls include speed, reverse, freeze, audio separation and a dissolve that moves the next clip into overlap. For subtitles, add timed text layers and edit each line. Audio uses rate-based pitch changes, bass and treble shelves and an optional rumble filter. Compression and VHS are visual simulations. Sharpening enhances edges; it cannot recover missing detail.

## Storage and output

Projects, fonts and imported media are stored in IndexedDB on this browser profile and origin. No user media is sent to a server. Keep original files: clearing site data or losing access to the origin loses the projects. Removing an asset removes the library entry; stored blobs may remain. There is no cross-device sync or portable project archive.

Mediabunny reads source blobs and seeks video with WebCodecs. The monitor and encoder share Canvas compositing and a worker for filter passes. Playback may drop preview frames under load. Export samples each output frame independently. The audio track uses Web Audio and a fallback AAC encoder when native encoding is missing. Codec availability depends on the browser and hardware. Render with the tab open. Choose WebM / VP9 / Opus if AVC or AAC is unavailable. 4K, HEVC and high frame rates are device dependent. Downloads buffer in memory and are limited to an estimated 400 MB; choose a file destination to stream where supported. The editor limits cached forward PCM audio to 512 MiB. Reverse playback may allocate an additional copy. Use shorter sources for long edits.
