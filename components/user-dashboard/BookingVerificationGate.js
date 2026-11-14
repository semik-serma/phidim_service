"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { fetchCurrentProfile } from "@/services/userProfileService";

export default function BookingVerificationGate({ children }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const owner = !isLoading && isAuthenticated && user ? `${user.id}:${user.email}:${user.role}` : null;
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState(null);
  const current = owner && state?.owner === owner && state.revision === revision;

  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    fetchCurrentProfile({ signal: controller.signal }).then(profile => {
      if (!controller.signal.aborted) setState({ owner, revision, verified: profile.is_verified === true });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ owner, revision, error: error.message || "Unable to check account verification. Please retry." });
    });
    return () => controller.abort();
  }, [owner, revision]);

  if (isLoading) return <p role="status">Checking account verification…</p>;
  if (!owner) return <p role="alert">Please sign in to book a service.</p>;
  if (!current) return <p role="status">Checking account verification…</p>;
  if (state.verified) return children;

  return (
    <section aria-label="Account verification" className="space-y-4 p-6">
      <h1 className="text-xl font-semibold">Account verification required</h1>
      <p role={state.error ? "alert" : "status"}>{state.error || "Your account is not verified. Please verify your account before creating a booking."}</p>
      <button type="button" className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white" onClick={() => setRevision(value => value + 1)}>
        {state.error ? "Retry verification check" : "Check verification again"}
      </button>
    </section>
  );
}
