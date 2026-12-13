"use client";

import { useEffect, useRef, useState } from "react";
import { BadgeCheck, UserRound, Upload, Pencil, X, Save, RefreshCw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { fetchTechnicianProfile, submitTechnicianVerification } from "@/services/technicianProfileService";
import { updateCurrentProfile } from "@/services/userProfileService";
import { djangoBrowserUrl } from "@/lib/djangoClient";

const DOCUMENTS = [['nagarita_front', 'Citizenship front (Nagarita)'], ['nagarita_back', 'Citizenship back (Nagarita)'], ['certificate', 'Certificate']];

function displayValue(value) {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return (typeof value === "string" && value.trim()) || typeof value === "number" ? value : "Not provided";
}

function Details({ items }) {
  return <dl className="grid gap-5 sm:grid-cols-2 text-sm">
    {items.map(([label, value]) => <div key={label}><dt className="text-slate-500">{label}</dt><dd className="mt-1 font-semibold break-words">{displayValue(value)}</dd></div>)}
  </dl>;
}

function ProfileImage({ url, label }) {
  const src = typeof url === "string" && /^(https?:\/\/|\/(?!\/))/i.test(url) ? djangoBrowserUrl(url) : null;
  return src ? <a href={src} target="_blank" rel="noopener noreferrer" className="block space-y-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
    <img src={src} alt={label} loading="lazy" className="h-48 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 object-contain" />
    <span className="block underline">Open {label.toLowerCase()}</span>
  </a> : <p className="rounded-xl bg-slate-50 dark:bg-slate-900 p-5 text-sm text-slate-500">No image provided</p>;
}

export function TechnicianProfile() {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isLoading || !isAuthenticated || !["TECHNICIAN", "ADMIN"].includes(user?.role)) return null;
  return <ProfileContent key={`${user.id}:${user.role}`} />;
}

function ProfileContent() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [files, setFiles] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef(null);

  // ── Edit-profile state ──────────────────────────────────────────────────
  const [showEditForm, setShowEditForm] = useState(false);
  const [editFields, setEditFields] = useState({ first_name: "", last_name: "", address: "", phone_number: "" });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const editRequest = useRef(null);

  function openEditForm() {
    setEditFields({
      first_name: profile?.first_name ?? "",
      last_name: profile?.last_name ?? "",
      address: profile?.address ?? "",
      phone_number: profile?.phone_number ?? profile?.phone ?? "",
    });
    setEditError("");
    setShowEditForm(true);
  }

  function cancelEditForm() {
    editRequest.current?.abort();
    editRequest.current = null;
    setShowEditForm(false);
    setEditError("");
  }

  async function submitEditForm(event) {
    event.preventDefault();
    if (editSaving) return;
    const controller = new AbortController();
    editRequest.current = controller;
    setEditSaving(true);
    setEditError("");
    try {
      const updated = await updateCurrentProfile(editFields, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setProfile(prev => ({ ...prev, ...updated }));
      setShowEditForm(false);
      setNotice("Profile updated successfully.");
    } catch (err) {
      if (!controller.signal.aborted) setEditError(err.message || "Unable to update profile.");
    } finally {
      if (!controller.signal.aborted) {
        editRequest.current = null;
        setEditSaving(false);
      }
    }
  }
  // ───────────────────────────────────────────────────────────────────────

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchTechnicianProfile({ signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setProfile(value);
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.message || "Unable to load your profile.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => () => request.current?.abort(), []);

  async function submit(event) {
    event.preventDefault();
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      await submitTechnicianVerification(files, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setShowForm(false);
      setFiles({});
      setNotice("Documents submitted successfully. Your verification status will appear here once updated.");
      setRevision(value => value + 1);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message || "Unable to submit verification documents.");
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setSubmitting(false);
      }
    }
  }

  const inputClass = "block w-full mt-2 rounded-xl border border-slate-300 dark:border-slate-700 p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-emerald-800";
  const technician = profile?.profile || {};
  const services = Array.isArray(technician.services) ? technician.services : [];
  const hasMissingVerificationDocument = DOCUMENTS.some(([field]) => !(typeof technician[field] === "string" && technician[field].trim()));
  return (
    <section aria-labelledby="technician-profile-title" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1c16] p-5 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="technician-profile-title" className="text-xl font-black">Profile</h1>
        <div className="flex items-center gap-3">
          {profile && !showEditForm && (
            <button
              type="button"
              disabled={loading || submitting}
              onClick={openEditForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white px-4 py-2 text-sm font-bold transition-colors disabled:opacity-50"
            >
              <Pencil size={14} aria-hidden="true" />
              Edit Profile
            </button>
          )}
          <button type="button" disabled={loading || submitting} onClick={() => setRevision(value => value + 1)} className="text-sm font-bold text-emerald-600 disabled:opacity-50">Refresh profile</button>
        </div>
      </div>
      {notice && <p role="status" className="rounded-xl bg-emerald-50 text-emerald-800 p-4 text-sm">{notice}</p>}
      {error && <div role="alert" className="rounded-xl bg-rose-50 text-rose-800 p-4 text-sm">{error} <button type="button" disabled={submitting || loading} onClick={() => setRevision(value => value + 1)} className="underline font-bold">Retry profile</button></div>}
      {loading ? <p role="status">Loading profile…</p> : profile && <>
        <div className="flex flex-wrap items-center gap-4">
          <div className="rounded-2xl bg-emerald-100 p-4 text-emerald-700"><UserRound size={30} aria-hidden="true" /></div>
          <div>
            <h2 className="text-lg font-bold">{[profile.first_name, profile.last_name].filter(Boolean).join(" ") || profile.name || profile.username || "Technician"}</h2>
            {profile.is_verified === true ? <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-600"><BadgeCheck size={20} aria-hidden="true" />Verified</span> : <span className="text-sm text-amber-700 dark:text-amber-400">Account not verified</span>}
          </div>
        </div>
        {/* ── Inline edit form ───────────────────────────────────────────── */}
        {showEditForm && (
          <form
            onSubmit={submitEditForm}
            aria-label="Edit profile"
            className="rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 p-5 space-y-5"
          >
            <h2 className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <Pencil size={16} aria-hidden="true" />
              Edit Profile
            </h2>
            {editError && (
              <p role="alert" className="rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 p-3 text-sm">
                {editError}
              </p>
            )}
            <fieldset disabled={editSaving} className="grid gap-4 sm:grid-cols-2">
              <legend className="sr-only">Profile information</legend>

              <div className="space-y-1">
                <label htmlFor="edit-first-name" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  First name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="edit-first-name"
                  type="text"
                  required
                  value={editFields.first_name}
                  onChange={e => setEditFields(f => ({ ...f, first_name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="e.g. Syam"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-last-name" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Last name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="edit-last-name"
                  type="text"
                  required
                  value={editFields.last_name}
                  onChange={e => setEditFields(f => ({ ...f, last_name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="e.g. Sharma"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-phone" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Phone number
                </label>
                <input
                  id="edit-phone"
                  type="tel"
                  value={editFields.phone_number}
                  onChange={e => setEditFields(f => ({ ...f, phone_number: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="e.g. 9812345678"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-address" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Address
                </label>
                <input
                  id="edit-address"
                  type="text"
                  value={editFields.address}
                  onChange={e => setEditFields(f => ({ ...f, address: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="e.g. Kathmandu, Nepal"
                />
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={editSaving}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold disabled:opacity-50 transition-colors"
              >
                {editSaving
                  ? <><RefreshCw size={15} className="animate-spin" aria-hidden="true" />Saving…</>
                  : <><Save size={15} aria-hidden="true" />Save changes</>}
              </button>
              <button
                type="button"
                onClick={cancelEditForm}
                disabled={editSaving}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-5 py-2.5 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                <X size={15} aria-hidden="true" />
                Cancel
              </button>
            </div>
          </form>
        )}
        {/* ─────────────────────────────────────────────────────────────── */}

        <section aria-labelledby="account-details-title" className="space-y-4">
          <h2 id="account-details-title" className="font-bold">Account details</h2>
          <Details items={[
            ['Account ID', profile.id], ['First name', profile.first_name], ['Last name', profile.last_name],
            ['Email', profile.email], ['Role', profile.role === 't' ? 'Technician (t)' : profile.role],
            ['Account phone number', profile.phone_number ?? profile.phone], ['Account address', profile.address],
            ['Account verified', profile.is_verified],
            ...(profile.username != null ? [['Username', profile.username]] : []),
          ]} />
        </section>
        <section aria-labelledby="technician-details-title" className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-4">
          <h2 id="technician-details-title" className="font-bold">Technician details</h2>
          <Details items={[
            ['Profile ID', technician.id], ['Linked user ID', technician.user],
            ['Phone number', technician.phone_number], ['Address', technician.address], ['Rating', technician.rating],
          ]} />
          <div className="text-sm"><p className="text-slate-500 mb-1">KYC verification</p>
            {technician.is_kyc_verified === true ? <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600"><BadgeCheck size={20} aria-hidden="true" />KYC verified</span> : <span className="font-semibold text-amber-700 dark:text-amber-400">{technician.is_kyc_verified === false ? 'KYC not verified' : 'Not provided'}</span>}
          </div>
        </section>
        <section aria-labelledby="technician-services-title" className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-4">
          <h2 id="technician-services-title" className="font-bold">Services ({services.length})</h2>
          {services.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {services.map(service => <article key={service.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 min-w-0">
              <h3 className="font-bold break-words">{displayValue(service.name)}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line break-words">{displayValue(service.description)}</p>
              <Details items={[["Service ID", service.id], ["Category ID", service.category]]} />
              <ProfileImage url={service.image} label={`${service.name || 'Service'} image`} />
            </article>)}
          </div> : <p className="text-sm text-slate-500">No services listed.</p>}
        </section>
        <section aria-labelledby="profile-documents-title" className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-4">
          <h2 id="profile-documents-title" className="font-bold">Uploaded documents</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {DOCUMENTS.map(([field, label]) => <div key={field} className="space-y-3 min-w-0"><h3 className="text-sm font-semibold">{label}</h3><ProfileImage url={technician[field]} label={label} /></div>)}
          </div>
        </section>
        {hasMissingVerificationDocument && <div className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-4">
          <p className="text-sm text-slate-500">Upload your citizenship document (front and back) and certificate to request account verification.</p>
          {!showForm ? <button type="button" onClick={() => setShowForm(true)} className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 text-sm font-bold">Verify account</button> : <form onSubmit={submit} className="space-y-5">
            <fieldset disabled={submitting} className="space-y-5">
              <legend className="font-bold mb-4">Verification documents</legend>
              {[['nagarita_front', 'Citizenship front (Nagarita)'], ['nagarita_back', 'Citizenship back (Nagarita)'], ['certificate', 'Certificate']].map(([field, label]) => <label key={field} htmlFor={field} className="block text-sm font-semibold">{label}<input id={field} name={field} type="file" accept="image/*" required className={inputClass} onChange={event => setFiles(value => ({ ...value, [field]: event.target.files?.[0] }))} /></label>)}
              <div className="flex flex-wrap gap-3">
                <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 text-sm font-bold disabled:opacity-50"><Upload size={16} aria-hidden="true" />{submitting ? "Submitting…" : "Submit verification"}</button>
                <button type="button" onClick={() => { setShowForm(false); setFiles({}); }} className="px-5 py-3 text-sm font-semibold">Cancel</button>
              </div>
            </fieldset>
          </form>}
        </div>}
      </>}
    </section>
  );
}
