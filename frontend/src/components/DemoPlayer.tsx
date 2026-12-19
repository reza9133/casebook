import { useCallback, useEffect, useRef, useState } from "react";
import { RingSpinner } from "./Spinners";
import { CopyButton } from "./ui";

export interface Chapter { t: number; title: string; blurb?: string }

const fmt = (s: number) => {
  if (!Number.isFinite(s)) return "0:00";
  const m = Math.floor(s / 60); const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
};
const RATES = [0.75, 1, 1.25, 1.5, 2];
const MP4 = "./demo/casebook-demo.mp4";
const WEBM = "./demo/casebook-demo.webm";

/**
 * Jumping around needs HTTP range requests. Most hosts support them, but some servers answer every request with the
 * whole file, and then the browser can only play from the start (a seek jumps back to 0:00). So the player asks for two
 * bytes first. If the answer is a proper partial response it streams the file as usual; if not, it downloads the file once
 * (about 20 MB, with a progress ring) and plays it from memory, where every position is available.
 */
type Source = { state: "probing" } | { state: "stream"; url: string } | { state: "download"; pct: number } | { state: "memory"; url: string } | { state: "failed" };

const pickUrl = () => {
  const t = document.createElement("video");
  const mp4 = t.canPlayType('video/mp4; codecs="avc1.640028"') || t.canPlayType("video/mp4");
  return mp4 ? MP4 : WEBM;
};

/**
 * A video player built for jumping around: click or drag the bar, press a chapter, use the keyboard, or open a link
 * with ?t=SECONDS. The file is served with keyframes every second and its index up front, so every position starts quickly.
 */
export function DemoPlayer({ chapters, startAt = 0 }: { chapters: Chapter[]; startAt?: number }) {
  const v = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [buf, setBuf] = useState(0);
  const [rate, setRate] = useState(1);
  const [muted, setMuted] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [fs, setFs] = useState(false);
  const drag = useRef(false);
  const [src, setSrc] = useState<Source>({ state: "probing" });

  useEffect(() => {
    const ctl = new AbortController();
    let made: string | null = null;
    const url = pickUrl();
    (async () => {
      try {
        const probe = await fetch(url, { headers: { Range: "bytes=0-1" }, signal: ctl.signal, cache: "no-store" });
        const type = probe.headers.get("content-type") || "";
        if (!probe.ok || /text\/html/i.test(type)) { setSrc({ state: "failed" }); return; }
        const ranged = probe.status === 206 && !!probe.headers.get("content-range");
        if (ranged) { await probe.body?.cancel().catch(() => undefined); setSrc({ state: "stream", url }); return; }
        // No range support: read the whole body that this response is already sending, with progress.
        const total = Number(probe.headers.get("content-length")) || 0;
        const reader = probe.body?.getReader();
        if (!reader) { setSrc({ state: "stream", url }); return; }
        const parts: Uint8Array[] = []; let got = 0;
        setSrc({ state: "download", pct: 0 });
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          parts.push(value); got += value.length;
          if (total) setSrc({ state: "download", pct: Math.min(99, Math.round((got / total) * 100)) });
        }
        made = URL.createObjectURL(new Blob(parts as BlobPart[], { type: url === MP4 ? "video/mp4" : "video/webm" }));
        setSrc({ state: "memory", url: made });
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setSrc({ state: "stream", url }); // let the browser try on its own
      }
    })();
    return () => { ctl.abort(); if (made) URL.revokeObjectURL(made); };
  }, []);

  const seek = useCallback((t: number, play = false) => {
    const el = v.current; if (!el) return;
    const d = Number.isFinite(el.duration) ? el.duration : dur;
    el.currentTime = Math.max(0, Math.min(t, d || t));
    setCur(el.currentTime);
    if (play) el.play().catch(() => undefined);
  }, [dur]);

  useEffect(() => {
    const el = v.current; if (!el) return;
    const meta = () => { setDur(el.duration); if (startAt > 0) el.currentTime = Math.min(startAt, el.duration - 0.1); };
    const upd = () => { if (!drag.current) setCur(el.currentTime); };
    const prog = () => { try { const b = el.buffered; let e = 0; for (let i = 0; i < b.length; i++) if (b.start(i) <= el.currentTime + 0.3 && b.end(i) > e) e = b.end(i); setBuf(e); } catch { /* ignore */ } };
    const on = (n: string, f: () => void) => el.addEventListener(n, f);
    const off = (n: string, f: () => void) => el.removeEventListener(n, f);
    const play = () => setPlaying(true), pause = () => setPlaying(false), wait = () => setWaiting(true), ready = () => setWaiting(false), err = () => setFailed(true);
    on("loadedmetadata", meta); on("timeupdate", upd); on("progress", prog); on("timeupdate", prog);
    on("play", play); on("pause", pause); on("ended", pause); on("waiting", wait); on("seeking", wait); on("seeked", ready); on("canplay", ready); on("playing", ready); on("error", err);
    if (el.readyState >= 1) meta();
    return () => { off("loadedmetadata", meta); off("timeupdate", upd); off("progress", prog); off("timeupdate", prog); off("play", play); off("pause", pause); off("ended", pause); off("waiting", wait); off("seeking", wait); off("seeked", ready); off("canplay", ready); off("playing", ready); off("error", err); };
  }, [startAt]);

  useEffect(() => {
    const h = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  const toggle = () => { const el = v.current; if (!el) return; if (el.paused) el.play().catch(() => undefined); else el.pause(); };
  const setSpeed = (r: number) => { setRate(r); if (v.current) v.current.playbackRate = r; };
  const fullscreen = () => { if (document.fullscreenElement) document.exitFullscreen(); else box.current?.requestFullscreen?.(); };

  const posToTime = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * (dur || 0);
  };
  const chapterAt = (t: number) => { let c = chapters[0]; for (const x of chapters) if (x.t <= t + 0.05) c = x; return c; };
  const here = chapters.length ? chapterAt(cur) : undefined;

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === "SELECT") return;
    const k = e.key;
    if (k === " " || k === "k") { e.preventDefault(); toggle(); }
    else if (k === "ArrowRight") { e.preventDefault(); seek(cur + 5); }
    else if (k === "ArrowLeft") { e.preventDefault(); seek(cur - 5); }
    else if (k === "l") seek(cur + 10);
    else if (k === "j") seek(cur - 10);
    else if (k === "f") fullscreen();
    else if (k === "m") { setMuted((m) => !m); if (v.current) v.current.muted = !muted; }
    else if (/^[0-9]$/.test(k)) seek((Number(k) / 10) * dur);
    else if (k === "Home") seek(0);
    else if (k === "End") seek(dur - 0.2);
  };

  const link = () => `${location.origin}${location.pathname}#/demo?t=${Math.floor(cur)}`;

  return (
    <div className="player-wrap">
      <div className={`player ${fs ? "fs" : ""}`} ref={box} tabIndex={0} onKeyDown={onKey} aria-label="Demo video player" data-testid="player">
        <video ref={v} preload="metadata" playsInline poster="./demo/poster.jpg" onClick={toggle} data-testid="video"
          src={src.state === "stream" || src.state === "memory" ? src.url : undefined} />
        {((waiting || src.state === "probing" || src.state === "download") && !failed && src.state !== "failed") && (
          <div className="player-wait">
            <RingSpinner size={42} tone="#fff" />
            {src.state === "download" && <span className="player-pct" data-testid="player-loading">Loading the video{src.pct ? ` ${src.pct}%` : ""}</span>}
          </div>
        )}
        {!playing && !failed && src.state !== "failed" && src.state !== "probing" && src.state !== "download" && <button className="player-big" onClick={toggle} aria-label="Play"><svg width="34" height="34" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg></button>}
        {(failed || src.state === "failed") && <div className="player-fail"><b>The video could not be loaded.</b><p className="small">Your browser may not support these formats, or the file is missing. Try reloading the page.</p></div>}
        <div className="player-ui">
          <div
            className="seek" ref={bar} role="slider" tabIndex={-1} aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(cur)} aria-valuetext={`${fmt(cur)} of ${fmt(dur)}`} data-testid="seekbar"
            onPointerDown={(e) => { drag.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); const t = posToTime(e.clientX); setCur(t); }}
            onPointerMove={(e) => { const t = posToTime(e.clientX); const r = bar.current!.getBoundingClientRect(); setHover({ x: e.clientX - r.left, t }); if (drag.current) setCur(t); }}
            onPointerUp={(e) => { if (drag.current) { drag.current = false; seek(posToTime(e.clientX)); } }}
            onPointerLeave={() => setHover(null)}
          >
            <i className="seek-buf" style={{ width: dur ? `${(buf / dur) * 100}%` : 0 }} />
            <i className="seek-cur" style={{ width: dur ? `${(cur / dur) * 100}%` : 0 }} />
            {dur > 0 && chapters.slice(1).map((c) => <b key={c.t} className="seek-tick" style={{ left: `${(c.t / dur) * 100}%` }} />)}
            <i className="seek-knob" style={{ left: dur ? `${(cur / dur) * 100}%` : 0 }} />
            {hover && dur > 0 && <span className="seek-tip" style={{ left: Math.max(50, Math.min(hover.x, (bar.current?.clientWidth ?? 300) - 50)) }}>{fmt(hover.t)}{chapters.length ? ` · ${chapterAt(hover.t)?.title}` : ""}</span>}
          </div>
          <div className="player-row">
            <button onClick={toggle} aria-label={playing ? "Pause" : "Play"} data-testid="playpause">{playing
              ? <svg width="20" height="20" viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" /></svg>
              : <svg width="20" height="20" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg>}</button>
            <button onClick={() => seek(cur - 10)} aria-label="Back 10 seconds" className="txt">−10s</button>
            <button onClick={() => seek(cur + 10)} aria-label="Forward 10 seconds" className="txt">+10s</button>
            <span className="player-time" data-testid="time">{fmt(cur)} / {fmt(dur)}</span>
            {here && <span className="player-chap">{here.title}</span>}
            <span className="grow" />
            <label className="rate"><span className="sr">Speed</span>
              <select value={rate} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Playback speed">{RATES.map((r) => <option key={r} value={r}>{r}×</option>)}</select></label>
            <button onClick={() => { setMuted((m) => !m); if (v.current) v.current.muted = !muted; }} aria-label={muted ? "Unmute" : "Mute"} className="txt">{muted ? "Unmute" : "Mute"}</button>
            <button onClick={fullscreen} aria-label="Fullscreen" className="txt">{fs ? "Exit" : "Full"}</button>
          </div>
        </div>
      </div>
      <div className="player-foot small muted row">
        <span>Click the bar, press a chapter, or use <kbd>←</kbd> <kbd>→</kbd> <kbd>J</kbd> <kbd>L</kbd> <kbd>Space</kbd> <kbd>0–9</kbd>.</span>
        <span className="grow" />
        <span>Link to this moment <CopyButton text={link()} label="Copy link to this moment" /></span>
      </div>
      {chapters.length > 0 && (
        <ol className="chapters" data-testid="chapters">
          {chapters.map((c, i) => {
            const end = chapters[i + 1]?.t ?? dur;
            const active = cur >= c.t - 0.05 && (cur < end || i === chapters.length - 1);
            return (
              <li key={c.t}>
                <button className={active ? "on" : ""} onClick={() => seek(c.t, true)} data-testid={`chapter-${i}`}>
                  <span className="ch-t mono">{fmt(c.t)}</span>
                  <span><b>{c.title}</b>{c.blurb && <small>{c.blurb}</small>}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
