"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Video, VideoOff, PhoneOff, X } from "lucide-react";
import styles from "./DemoVideoCall.module.css";

// Use the same relay configuration as the standalone call room.
const rtcConfig = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.relay.metered.ca:80" },
    {
      urls: [
        "turn:global.relay.metered.ca:80",
        "turn:global.relay.metered.ca:80?transport=tcp",
        "turn:global.relay.metered.ca:443",
        "turns:global.relay.metered.ca:443?transport=tcp",
      ],
      username: "94b390e1c0ffea3c09a2fd10",
      credential: "AkGnfU9NzZmVXHFi",
    },
  ],
};

export default function BookingVideoCall({ partner, localName, bookingId, callHost, onClose }) {
  const dialog = useRef(null);
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const stream = useRef(null);
  const [status, setStatus] = useState("Opening camera and microphone...");
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [retry, setRetry] = useState(0);
  const [canRetry, setCanRetry] = useState(false);
  const name = partner?.displayName || partner?.name || "Your contact";

  useEffect(() => {
    let disposed = false;
    let socket = null;
    let peer = null;
    let candidates = [];
    let signals = Promise.resolve();
    let serverAddress = "the configured call server";
    setCanRetry(false);
    setReady(false);
    setMuted(false);
    setCameraOff(false);
    setStatus("Opening camera and microphone...");
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();

    const updateStatus = (message) => { if (!disposed) setStatus(message); };
    const closePeer = () => {
      if (peer) {
        peer.ontrack = null;
        peer.onicecandidate = null;
        peer.onconnectionstatechange = null;
        peer.close();
        peer = null;
      }
      candidates = [];
      if (remoteVideo.current) remoteVideo.current.srcObject = null;
    };
    const stopMedia = () => {
      closePeer();
      stream.current?.getTracks().forEach(track => track.stop());
      stream.current = null;
      if (localVideo.current) localVideo.current.srcObject = null;
    };
    const send = (message) => {
      if (!disposed && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    };
    const createPeer = () => {
      if (peer) return peer;
      const connection = new RTCPeerConnection(rtcConfig);
      peer = connection;
      stream.current.getTracks().forEach(track => connection.addTrack(track, stream.current));
      connection.ontrack = (event) => {
        if (disposed || peer !== connection || !remoteVideo.current) return;
        remoteVideo.current.srcObject = event.streams[0] || new MediaStream(connection.getReceivers().map(receiver => receiver.track));
      };
      connection.onicecandidate = (event) => {
        if (event.candidate) send({ type: "ice-candidate", candidate: event.candidate });
      };
      connection.onconnectionstatechange = () => {
        if (peer !== connection) return;
        if (connection.connectionState === "connected") updateStatus("Connected!");
        if (connection.connectionState === "disconnected") updateStatus("Connection interrupted. Reconnecting...");
        if (connection.connectionState === "failed") updateStatus("Call connection failed. End the call and try again.");
      };
      return connection;
    };
    const flushCandidates = async (connection) => {
      const queued = candidates;
      candidates = [];
      for (const candidate of queued) {
        if (disposed || peer !== connection) return;
        await connection.addIceCandidate(candidate);
      }
    };
    const handleSignal = async (message) => {
      if (disposed) return;
      switch (message.type) {
        case "joined":
          updateStatus(message.count === 1 ? "Waiting for the other person to join..." : "Joined. Waiting for the call to start...");
          break;
        case "peer-joined": {
          closePeer();
          updateStatus("The other person joined. Connecting...");
          const connection = createPeer();
          await connection.setLocalDescription(await connection.createOffer());
          send({ type: "offer", sdp: connection.localDescription });
          break;
        }
        case "offer": {
          const connection = createPeer();
          await connection.setRemoteDescription(message.sdp);
          await flushCandidates(connection);
          if (disposed) return;
          await connection.setLocalDescription(await connection.createAnswer());
          send({ type: "answer", sdp: connection.localDescription });
          break;
        }
        case "answer":
          if (peer) {
            const connection = peer;
            await connection.setRemoteDescription(message.sdp);
            await flushCandidates(connection);
          }
          break;
        case "ice-candidate":
          if (!message.candidate) break;
          if (peer?.remoteDescription) await peer.addIceCandidate(message.candidate);
          else candidates.push(message.candidate);
          break;
        case "peer-left":
          closePeer();
          updateStatus("The other person left. Waiting for them to rejoin...");
          break;
      }
    };

    async function start() {
      try {
        const url = new URL(callHost);
        if (!["http:", "https:", "ws:", "wss:"].includes(url.protocol)) throw new Error("Invalid video-call server address.");
        url.protocol = ["https:", "wss:"].includes(url.protocol) ? "wss:" : "ws:";
        url.pathname = `/ws/call/booking_${encodeURIComponent(bookingId)}/`;
        url.search = "";
        url.hash = "";
        serverAddress = url.host;
        if (window.location.protocol === "https:" && url.protocol !== "wss:") {
          throw new Error("Configure NEXT_PUBLIC_VIDEO_CALL_URL with an HTTPS or WSS address when using the frontend over HTTPS.");
        }
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera and microphone access requires HTTPS or localhost and a supported browser.");
        const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (disposed) { media.getTracks().forEach(track => track.stop()); return; }
        stream.current = media;
        localVideo.current.srcObject = media;
        setReady(true);
        updateStatus("Connecting to the call server...");
        socket = new WebSocket(url.toString());
        socket.onopen = () => updateStatus("Connected to server. Waiting for the other person...");
        socket.onmessage = (event) => {
          // Keep offers, answers and ICE candidates in server arrival order.
          signals = signals.then(() => handleSignal(JSON.parse(event.data))).catch(() => {
            updateStatus("Unable to establish the call. End the call and try again.");
          });
        };
        socket.onerror = () => updateStatus(`Unable to reach the call server at ${serverAddress}. Check that Django or its tunnel is running.`);
        socket.onclose = (event) => {
          if (disposed) return;
          stopMedia();
          setReady(false);
          setCanRetry(true);
          updateStatus(event.code === 4001 ? "Room is full (1-1 calls only)." : `Call server connection closed at ${serverAddress} (code ${event.code}). Check that Django or its tunnel is running, then retry.`);
        };
      } catch (error) {
        if (disposed) return;
        stopMedia();
        setReady(false);
        setCanRetry(true);
        updateStatus(`Unable to start call: ${error.message}`);
      }
    }
    const disconnect = () => {
      disposed = true;
      if (socket) {
        socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
        socket.close();
      }
      stopMedia();
    };
    window.addEventListener("pagehide", disconnect);
    start();
    return () => {
      disconnect();
      window.removeEventListener("pagehide", disconnect);
      document.body.style.overflow = previousOverflow;
    };
  }, [bookingId, callHost, retry]);

  function handleKeyDown(event) {
    if (event.key === "Escape") { event.preventDefault(); onClose(); }
    if (event.key !== "Tab") return;
    const buttons = dialog.current?.querySelectorAll("button:not([disabled])");
    if (!buttons?.length) return;
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (event.shiftKey && [first, dialog.current].includes(document.activeElement)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && [last, dialog.current].includes(document.activeElement)) { event.preventDefault(); first.focus(); }
  }

  return <div className={styles.overlay}>
    <section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="booking-call-title" onKeyDown={handleKeyDown} className={styles.dialog}>
      <header className={styles.header}>
        <div className={styles.brand}><span className={styles.brandIcon}><Video size={22} /></span><div><h2 id="booking-call-title">Video call with {name}</h2><p>Booking #{bookingId}</p></div></div>
        <div className={styles.headerActions}><button type="button" onClick={onClose} aria-label="Close video call"><X size={20} /></button></div>
      </header>
      <div className={styles.callVideos}>
        <figure><video ref={localVideo} autoPlay playsInline muted aria-label="Your local camera preview" /><figcaption>{localName || "You"} (You){muted ? " · Muted" : ""}{cameraOff ? " · Camera off" : ""}</figcaption></figure>
        <figure><video ref={remoteVideo} autoPlay playsInline aria-label={`${name}'s video`} /><figcaption>{name}</figcaption></figure>
      </div>
      <p className={styles.callStatus} role="status" aria-live="polite">{status}</p>
      <footer className={styles.footer}>
        <div className={styles.controls}>
          {canRetry && <button type="button" className={styles.control} onClick={() => setRetry(value => value + 1)}>Retry call</button>}
          <button type="button" className={styles.control} disabled={!ready} aria-pressed={muted} onClick={() => { stream.current?.getAudioTracks().forEach(track => { track.enabled = muted; }); setMuted(!muted); }}>{muted ? <MicOff size={20} /> : <Mic size={20} />}<span>{muted ? "Unmute" : "Mute"}</span></button>
          <button type="button" className={styles.control} disabled={!ready} aria-pressed={cameraOff} onClick={() => { stream.current?.getVideoTracks().forEach(track => { track.enabled = cameraOff; }); setCameraOff(!cameraOff); }}>{cameraOff ? <VideoOff size={20} /> : <Video size={20} />}<span>{cameraOff ? "Camera On" : "Camera Off"}</span></button>
          <button type="button" className={styles.endCall} onClick={onClose} aria-label="Hang up"><PhoneOff size={20} /><span>Hang Up</span></button>
        </div>
      </footer>
    </section>
  </div>;
}
