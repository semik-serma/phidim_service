"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Mail, MapPin, Phone, Star, UserRound, Wrench } from "lucide-react";
import { fetchCurrentProfile, updateCurrentProfile } from "@/services/userProfileService";
import AccountVerification from "./AccountVerification";
import styles from "./UserDashboardNewUI.module.css";

const EMPTY_FORM = { first_name: "", last_name: "", address: "", phone_number: "" };

function roleName(role) {
  return ({ u: "Customer", t: "Technician", a: "Administrator", USER: "Customer", TECHNICIAN: "Technician", ADMIN: "Administrator" })[role] || role || "User";
}

export default function UserProfileTab({ owner }) {
  const [state, setState] = useState({ owner: null, profile: null, loading: true, error: "" });
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    setState({ owner, profile: null, loading: true, error: "" });
    setEditing(false);
    setMessage("");
    fetchCurrentProfile({ signal: controller.signal }).then(profile => {
      if (!controller.signal.aborted) setState({ owner, profile, loading: false, error: "" });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ owner, profile: null, loading: false, error: error.message || "Unable to load your profile. Please retry." });
    });
    return () => controller.abort();
  }, [owner]);

  const current = state.owner === owner ? state : { profile: null, loading: true, error: "" };
  const profile = current.profile;

  function startEditing() {
    setForm({
      first_name: profile.first_name || "",
      last_name: profile.last_name || "",
      address: profile.address || profile.profile?.address || "",
      phone_number: profile.phone_number || profile.profile?.phone_number || "",
    });
    setSaveError("");
    setMessage("");
    setEditing(true);
  }

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setSaveError("");
    setMessage("");
    try {
      const saved = await updateCurrentProfile(form);
      setState(value => ({ ...value, profile: { ...value.profile, ...saved }, error: "" }));
      setEditing(false);
      setMessage("Profile updated successfully.");
    } catch (error) {
      setSaveError(error.message || "Unable to update your profile. Please retry.");
    } finally {
      setSaving(false);
    }
  }

  function markVerified() {
    setState(value => ({ ...value, profile: { ...value.profile, is_verified: true } }));
    setMessage("Your account is verified.");
  }

  if (current.loading) return <section className={styles.card}><p className={styles.empty} role="status">Loading profile…</p></section>;
  if (current.error) return <section className={styles.card}><p className={styles.empty} role="alert">{current.error}</p></section>;
  if (!profile) return null;

  const name = [profile.first_name, profile.last_name].filter(Boolean).join(" ") || "User";
  const address = profile.address || profile.profile?.address || "Not provided";
  const phone = profile.phone_number || profile.profile?.phone_number || "Not provided";
  const services = Array.isArray(profile.profile?.services) ? profile.profile.services : [];
  const verified = profile.is_verified === true;

  return (
    <section id="profile" aria-labelledby="profile-title" className={`${styles.card} ${styles.profileCard}`}>
      <div className={styles.cardHeader}>
        <span className={styles.bookingIcon}><UserRound size={24} aria-hidden="true" /></span>
        <div><h1 id="profile-title">My Profile</h1><p>Your current account information</p></div>
        {!editing && <button type="button" className={styles.editProfileButton} onClick={startEditing}>Edit profile</button>}
      </div>

      {message && <p className={styles.successMessage} role="status">{message}</p>}

      {editing ? (
        <form className={styles.profileForm} onSubmit={saveProfile}>
          <label><span>First name</span><input required value={form.first_name} disabled={saving} onChange={event => setForm({ ...form, first_name: event.target.value })} /></label>
          <label><span>Last name</span><input required value={form.last_name} disabled={saving} onChange={event => setForm({ ...form, last_name: event.target.value })} /></label>
          <label><span>Address</span><input value={form.address} disabled={saving} onChange={event => setForm({ ...form, address: event.target.value })} /></label>
          <label><span>Phone number</span><input type="tel" value={form.phone_number} disabled={saving} onChange={event => setForm({ ...form, phone_number: event.target.value })} /></label>
          {saveError && <p className={styles.formError} role="alert">{saveError}</p>}
          <div className={styles.formActions}>
            <button type="button" className={styles.cancelButton} disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
            <button type="submit" className={styles.saveButton} disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>
          </div>
        </form>
      ) : (
        <>
          <div className={styles.profileSummary}>
            <div className={styles.profileAvatar} aria-hidden="true">{name.charAt(0).toUpperCase()}</div>
            <div className={styles.profileIdentity}>
              <div className={styles.profileNameRow}><h2>{name}</h2><span className={verified ? styles.verifiedBadge : styles.unverifiedBadge}><BadgeCheck size={14} />{verified ? "Verified" : "Not verified"}</span></div>
              <p>{roleName(profile.role)}</p>
            </div>
          </div>
          <dl className={styles.profileDetails}>
            <div><dt><Mail size={17} />Email</dt><dd>{profile.email}</dd></div>
            <div><dt><Phone size={17} />Phone number</dt><dd>{phone}</dd></div>
            <div><dt><MapPin size={17} />Address</dt><dd>{address}</dd></div>
            {profile.profile?.rating != null && <div><dt><Star size={17} />Rating</dt><dd>{profile.profile.rating}</dd></div>}
          </dl>
          {!verified && <AccountVerification key={profile.id} profileId={profile.id} onVerified={markVerified} />}
          {services.length > 0 && (
            <div className={styles.profileServices}>
              <h2><Wrench size={18} />Services</h2>
              <div className={styles.serviceList}>{services.map(service => <span key={service.id}>{service.name}</span>)}</div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
