"use client";

import { useEffect, useState } from "react";
import { sendVerificationCode, verifyAccount } from "@/services/userProfileService";
import styles from "./UserDashboardNewUI.module.css";

const RESEND_COOLDOWN_SECONDS = 30;

export default function AccountVerification({ profileId, onVerified }) {
  const storageKey = `phidim:verification-resend-until:${profileId}`;
  const [code, setCode] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [resendUntil, setResendUntil] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    try {
      const deadline = Number(sessionStorage.getItem(storageKey));
      if (Number.isFinite(deadline)) {
        setResendUntil(deadline);
        setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
      }
    } catch {
      // The countdown still works while this panel is open.
    }
  }, [storageKey]);

  useEffect(() => {
    if (secondsLeft === 0) return;
    const delay = Math.max(0, resendUntil - Date.now() - (secondsLeft - 1) * 1000);
    const timer = setTimeout(() => {
      setSecondsLeft(Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000)));
    }, delay);
    return () => clearTimeout(timer);
  }, [resendUntil, secondsLeft]);

  async function sendCode() {
    if (pending || secondsLeft > 0) return;
    setPending("send");
    setError("");
    setSent(false);
    try {
      await sendVerificationCode();
      const deadline = Date.now() + RESEND_COOLDOWN_SECONDS * 1000;
      setResendUntil(deadline);
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
      setSent(true);
      try {
        sessionStorage.setItem(storageKey, String(deadline));
      } catch {
        // The countdown still works while this panel is open.
      }
    } catch (error) {
      setError(error.message || "Unable to send a verification code. Please try again.");
    } finally {
      setPending("");
    }
  }

  async function submitCode(event) {
    event.preventDefault();
    if (pending || !code.trim()) return;
    setPending("verify");
    setError("");
    setSent(false);
    try {
      await verifyAccount(code);
      onVerified();
    } catch (error) {
      setError(error.message || "Unable to verify your account. Please try again.");
    } finally {
      setPending("");
    }
  }

  let sendLabel = resendUntil ? "Resend code" : "Send code";
  if (secondsLeft > 0) sendLabel = `Resend in ${secondsLeft}s`;
  if (pending === "send") sendLabel = "Sending…";

  return (
    <section className={styles.accountVerification} aria-labelledby="account-verification-title">
      <h2 id="account-verification-title">Verify your account</h2>
      <p>Request a verification code for the email address on your profile.</p>
      {sent && <p className={styles.successMessage} role="status">Code sent. Check your email.</p>}
      {error && <p className={styles.formError} role="alert">{error}</p>}
      <form className={`${styles.profileForm} ${styles.verificationForm}`} onSubmit={submitCode}>
        <label>
          <span>Verification code</span>
          <input
            type="text"
            value={code}
            onChange={event => setCode(event.target.value)}
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            disabled={Boolean(pending)}
            required
          />
        </label>
        <div className={styles.formActions}>
          <button type="button" className={styles.cancelButton} disabled={Boolean(pending) || secondsLeft > 0} onClick={sendCode}>{sendLabel}</button>
          <button type="submit" className={styles.saveButton} disabled={Boolean(pending) || !code.trim()}>{pending === "verify" ? "Verifying…" : "Verify account"}</button>
        </div>
      </form>
    </section>
  );
}
