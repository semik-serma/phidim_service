"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Video, VideoOff, Mic, MicOff, PhoneOff, Maximize2, Minimize2, Volume2, VolumeX, Captions, Signal, ArrowUpRight, X, Check, Headphones } from "lucide-react";
import styles from "./DemoVideoCall.module.css";
import { useBookingCall } from "./BookingCallProvider";
import { BOOKING_REALTIME_ENABLED, BOOKING_REALTIME_NOTICE } from "@/lib/backendConfig";

export function DemoVideoCallButton({ partner, localName = "You", bookingId }) {
  const [open, setOpen] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  const trigger = useRef(null);
  const bookingCall = bookingId != null;
  const unavailable = bookingCall && !BOOKING_REALTIME_ENABLED;
  const bookingCalls = useBookingCall();
  const close = () => { setOpen(false); trigger.current?.focus(); };
  return <>
    <button ref={trigger} type="button" className={styles.launch} disabled={bookingCall && !unavailable && (!bookingCalls?.connected || bookingCalls?.isCallActive)} onClick={() => {
      if (unavailable) setShowNotice(true);
      else if (bookingCall) bookingCalls?.startCall({ bookingId, partner, localName });
      else setOpen(true);
    }} aria-label="Video Call">
      <Video size={17} aria-hidden="true" /><span>Video Call</span>
    </button>
    {unavailable && showNotice && <p role="status">{BOOKING_REALTIME_NOTICE}</p>}
    {open && !bookingCall && createPortal(<DemoVideoCall partner={partner} localName={localName} onClose={close} />, document.body)}
  </>;
}

export function DemoVideoCall({ partner, localName, bookingId, onClose }) {
  const name = partner?.displayName || partner?.name || "Your contact";
  const technician = String(partner?.role).toUpperCase() === "TECHNICIAN";
  const [phase, setPhase] = useState("calling");
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState(false);
  const [cameraMessage, setCameraMessage] = useState("");
  const [sound, setSound] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [line, setLine] = useState(0);
  const dialog = useRef(null);
  const video = useRef(null);
  const stream = useRef(null);
  const cameraRequest = useRef(0);
  const cameraPending = useRef(false);
  const started = useRef(0);
  const lines = technician ? [
    "Hi! Thanks for joining. Let's take a look at what you need help with.",
    "Could you show me the area that needs attention?",
    "That helps. I can walk you through the next steps.",
    "We can confirm the details together before your service visit.",
  ] : [
    "Hi! Thanks for taking my call. I'd like to discuss my service request.",
    "Let me show you the area that needs attention.",
    "Could you explain what the next steps would be?",
    "That sounds good. Thank you for helping me with this.",
  ];
  const connected = phase === "connected";
  const speaking = connected && elapsed % 9 < 6;
  const duration = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    const connecting = setTimeout(() => setPhase("connecting"), 1300);
    const accept = setTimeout(() => { started.current = Date.now(); setPhase("connected"); }, 3100);
    return () => {
      clearTimeout(connecting); clearTimeout(accept);
      document.body.style.overflow = previousOverflow;
      cameraRequest.current += 1;
      stream.current?.getTracks().forEach(track => track.stop());
      window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    if (!connected) return;
    const timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - started.current) / 1000);
      setElapsed(seconds);
      setLine(Math.floor(seconds / 9) % 4);
    }, 500);
    return () => clearInterval(timer);
  }, [connected]);

  useEffect(() => {
    if (!connected || !sound || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    const utterance = new window.SpeechSynthesisUtterance(lines[line]);
    utterance.rate = 0.94;
    window.speechSynthesis.speak(utterance);
    return () => window.speechSynthesis.cancel();
  }, [connected, sound, line, technician]);

  async function toggleCamera() {
    if (cameraPending.current) return;
    if (camera) {
      cameraRequest.current += 1;
      stream.current?.getTracks().forEach(track => track.stop());
      stream.current = null;
      setCamera(false);
      return;
    }
    const request = ++cameraRequest.current;
    cameraPending.current = true;
    setCameraMessage("Opening your camera…");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("unavailable");
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      if (request !== cameraRequest.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media;
      setCamera(true);
      setCameraMessage("");
    } catch {
      if (request === cameraRequest.current) setCameraMessage("Camera unavailable. You can continue with your avatar.");
    } finally { cameraPending.current = false; }
  }

  useEffect(() => {
    if (camera && video.current) {
      video.current.srcObject = stream.current;
      video.current.play().catch(() => setCameraMessage("Tap the preview to play your camera."));
    }
  }, [camera]);

  function handleKeyDown(event) {
    if (event.key === "Escape") { event.preventDefault(); onClose(); }
    if (event.key !== "Tab") return;
    const buttons = dialog.current?.querySelectorAll("button:not([disabled])");
    if (!buttons?.length) return;
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first.focus(); }
  }

  return <div className={styles.overlay}>
    <section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="demo-call-title" onKeyDown={handleKeyDown} className={`${styles.dialog} ${expanded ? styles.expanded : ""}`}>
      <header className={styles.header}>
        <div className={styles.brand}><span className={styles.brandIcon}><Video size={22} /></span><div><h2 id="demo-call-title">Phidim Connect</h2><p>{bookingId ? `Service consultation · Booking #${bookingId}` : "A better connection, wherever you are"}</p></div></div>
        <div className={styles.headerActions}><span className={styles.demoBadge}>DEMO CALL</span><button type="button" aria-label={expanded ? "Restore call size" : "Expand call"} onClick={() => setExpanded(!expanded)}>{expanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button><button type="button" onClick={onClose} aria-label="Close video call"><X size={20} /></button></div>
      </header>

      <div className={styles.stage}>
        <div className={styles.stageTop}><span className={styles.connection}><i />{connected ? "Connected" : phase === "calling" ? "Calling…" : "Connecting…"}<span className={styles.timer}>{connected ? duration : ""}</span></span><span className={styles.quality}><Signal size={15} />{connected ? "Demo connection" : "Setting things up"}</span></div>
        <div className={styles.remote}>
          <div className={`${styles.avatarOrbit} ${speaking || !connected ? styles.activeOrbit : ""}`}>
            <div className={styles.orbitOne} /><div className={styles.orbitTwo} />
            <div className={styles.avatar}>{name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()}<span><Video size={18} /></span></div>
          </div>
          <h3>{name}</h3><p role="status">{connected ? (speaking ? "Speaking in the demo" : "Listening…") : phase === "calling" ? "Waiting for the demo participant to join" : "Bringing your conversation to life"}</p>
          <div className={`${styles.wave} ${speaking ? styles.waveActive : ""}`} aria-hidden="true">{Array.from({ length: 17 }, (_, i) => <i key={i} style={{ "--bar": `${10 + ((i * 7) % 23)}px`, animationDelay: `${i * 65}ms` }} />)}</div>
        </div>
        <div className={styles.localPreview}>
          {camera ? <video ref={video} autoPlay muted playsInline onClick={() => video.current?.play().catch(() => {})} aria-label="Your local camera preview" /> : <div className={styles.localAvatar}>{localName?.trim()?.[0]?.toUpperCase() || "Y"}</div>}
          <span className={styles.previewLabel}>You {muted && <MicOff size={12} />}</span>
          {!camera && <span className={styles.cameraOff}>Camera off</span>}
        </div>
        {connected && captions && <div className={styles.caption}><span>{name} <small>Sample dialogue</small></span><p>{lines[line]}</p></div>}
        <div className={styles.participant}><span className={styles.participantDot} /><span>{name}<small>{technician ? "Technician" : "Customer"} · Demo participant</small></span>{speaking && <Volume2 size={16} />}</div>
      </div>

      <div className={styles.notice} role="status">{cameraMessage || (connected ? "You're in a simulated call. No one is contacted; your camera preview stays on this device." : "Your demo participant will join automatically in a moment.")}</div>
      <footer className={styles.footer}>
        <div className={styles.sessionInfo}><Headphones size={19} /><span>Service video call<small>{connected ? "2 participants · Demo session" : "Getting connected"}</small></span></div>
        <div className={styles.controls}>
          <Control label={muted ? "Unmute" : "Mute"} active={muted} onClick={() => setMuted(!muted)} icon={muted ? MicOff : Mic} />
          <Control label={camera ? "Camera off" : "Camera on"} active={!camera} onClick={toggleCamera} icon={camera ? Video : VideoOff} />
          <Control label={sound ? "Voice off" : "Demo voice"} active={sound} onClick={() => setSound(!sound)} icon={sound ? Volume2 : VolumeX} />
          <Control label="Captions" active={captions} onClick={() => setCaptions(!captions)} icon={Captions} />
          <button type="button" onClick={onClose} className={styles.endCall} aria-label="End call"><PhoneOff size={20} /><span>End call</span></button>
        </div>
        <div className={styles.footerNote}><Check size={14} /> Local demo <ArrowUpRight size={14} /></div>
      </footer>
    </section>
  </div>;
}

function Control({ label, active, onClick, icon: Icon }) {
  return <button type="button" className={`${styles.control} ${active ? styles.controlActive : ""}`} onClick={onClick} aria-label={label} aria-pressed={active} title={label}><Icon size={20} /><span>{label}</span></button>;
}
