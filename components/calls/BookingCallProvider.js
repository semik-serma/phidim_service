"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { buildCallSocketUrl, getCallHost, getCallToken } from "@/lib/bookingCallSocket";
import { BOOKING_REALTIME_ENABLED } from "@/lib/backendConfig";
import { IncomingCallBanner } from "./IncomingCallBanner";
import BookingVideoCall from "./BookingVideoCall";
import styles from "./DemoVideoCall.module.css";

const BookingCallContext = createContext(null);
export const useBookingCall = () => useContext(BookingCallContext);

export function BookingCallProvider({ children }) {
  const { user } = useAuth();
  const socket = useRef(null);
  const active = useRef(null);
  const [call, setCall] = useState(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [reconnect, setReconnect] = useState(0);
  const update = (value) => { active.current = value; setCall(value); };
  const send = (type, bookingId) => {
    if (socket.current?.readyState !== WebSocket.OPEN) throw new Error("Call notifications are disconnected. Reconnect and try again.");
    socket.current.send(JSON.stringify({ type, booking_id: bookingId }));
  };

  useEffect(() => {
    if (!BOOKING_REALTIME_ENABLED || !user) return;
    let disposed = false;
    let retryTimer;
    let connection;
    setConnected(false);
    const connect = () => {
      try {
        // Set this variable if Django uses a different route for the no-room consumer.
        const path = process.env.NEXT_PUBLIC_CALL_NOTIFICATION_PATH || "/ws/call/";
        connection = new WebSocket(buildCallSocketUrl(getCallHost(), path, getCallToken(), window.location.protocol));
        socket.current = connection;
        connection.onmessage = ({ data }) => {
          if (disposed) return;
          let message;
          try { message = JSON.parse(data); } catch { return; }
          if (message.type === "notification-connected") { setConnected(true); return; }
          if (message.type === "call-error") {
            setError(message.message || "Unable to complete the call request.");
            if (active.current?.phase !== "accepted") update(null);
            return;
          }
          if (!Number.isSafeInteger(message.booking_id) || message.booking_id <= 0) return;
          const current = active.current;
          if (message.type === "incoming-call") {
            if (current) {
              if (current.bookingId !== message.booking_id) send("reject-call", message.booking_id);
              return;
            }
            setError("");
            update({ bookingId: message.booking_id, phase: "incoming", caller: { id: message.caller_id, name: `Caller #${message.caller_id} · Booking #${message.booking_id}` }, callType: "video" });
            return;
          }
          if (!current || current.bookingId !== message.booking_id) return;
          if (message.type === "call-sent" && current.phase === "sending") update({ ...current, phase: "ringing" });
          if (message.type === "call-accepted") update({ ...current, phase: "accepted" });
          if (["call-rejected", "call-cancelled"].includes(message.type)) {
            update(null);
            setError(message.type === "call-rejected" ? "Your call was declined." : "The caller cancelled the call.");
          }
        };
        connection.onclose = (event) => {
          if (disposed) return;
          setConnected(false);
          if (active.current && active.current.phase !== "accepted") {
            update(null);
            setError("Call notification connection lost. The invitation may remain pending for up to 90 seconds.");
          }
          if (![4003, 4004].includes(event.code)) retryTimer = setTimeout(connect, 3000);
          else setError("Call notifications could not connect. Check your sign-in and the Django notification route.");
        };
        connection.onerror = () => {};
      } catch (reason) { setError(reason.message); }
    };
    connect();
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      connection?.close();
      socket.current = null;
      update(null);
    };
  }, [user?.id, reconnect]);

  useEffect(() => {
    if (!call || call.phase === "accepted") return;
    const timer = setTimeout(() => {
      if (active.current?.phase === "accepted") return;
      try { send(call.phase === "incoming" || call.phase === "accepting" ? "reject-call" : "cancel-call", call.bookingId); } catch {}
      update(null);
      setError("No answer. The call invitation expired.");
    }, 90000);
    return () => clearTimeout(timer);
  }, [call?.bookingId, call?.phase === "accepted"]);

  function startCall({ bookingId, partner, localName }) {
    const id = Number(bookingId);
    if (!Number.isSafeInteger(id) || id <= 0) { setError("A valid booking is required to call."); return; }
    if (active.current) { setError("Please finish your current call first."); return; }
    try {
      if (!connected) throw new Error("Call notifications are connecting. Please try again shortly.");
      send("call", id);
      setError("");
      update({ bookingId: id, partner, localName, phase: "sending" });
    } catch (reason) { setError(reason.message); }
  }
  function respond(type) {
    if (!active.current) return;
    try {
      send(type, active.current.bookingId);
      if (type === "accept-call") update({ ...active.current, phase: "accepting" });
      else update(null);
    } catch (reason) { setError(reason.message); }
  }

  return <BookingCallContext.Provider value={{ startCall, connected, isCallActive: !!call }}>
    {children}
    {error && <div role="alert" className="fixed bottom-6 right-4 z-[1000000] max-w-md rounded-2xl bg-slate-900 p-4 text-white shadow-xl">
      <p>{error}</p><button type="button" onClick={() => setError("")} className="mt-2 mr-4 underline">Dismiss</button>
      {!connected && <button type="button" onClick={() => { setError(""); setReconnect(value => value + 1); }} className="underline">Reconnect</button>}
    </div>}
    <IncomingCallBanner incomingCall={call?.phase === "incoming" ? call : null} onAccept={() => respond("accept-call")} onDecline={() => respond("reject-call")} />
    {call && ["sending", "ringing", "accepting"].includes(call.phase) && <div className={styles.overlay}>
      <section role="dialog" aria-modal="true" aria-label="Call invitation" className={styles.dialog}>
        <header className={styles.header}><h2>Video call · Booking #{call.bookingId}</h2></header>
        <p className={styles.callStatus} role="status">{call.phase === "accepting" ? "Accepting call..." : call.phase === "sending" ? "Sending call request..." : "Ringing. Waiting for the other person to accept..."}</p>
        {call.phase !== "accepting" && <footer className={styles.footer}><button autoFocus type="button" className={styles.endCall} onClick={() => respond("cancel-call")}>Cancel call</button></footer>}
      </section>
    </div>}
    {call?.phase === "accepted" && <BookingVideoCall bookingId={call.bookingId} partner={call.partner || call.caller} localName={call.localName || user?.displayName || user?.name} callHost={getCallHost()} onClose={() => update(null)} />}
  </BookingCallContext.Provider>;
}
