"use client";

import { useEffect, useRef, useState } from "react";
import { createHeroBanner } from "@/services/heroBannerService";
import { refreshHeroCarouselSlides } from "@/lib/heroCarouselStore";

export function HomepageCarouselManager() {
  const [images, setImages] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const pending = useRef(false);

  useEffect(() => {
    const urls = images.map(file => file ? URL.createObjectURL(file) : null);
    setPreviews(urls);
    return () => urls.forEach(url => { if (url) URL.revokeObjectURL(url); });
  }, [images]);

  function selectImage(event, index) {
    const file = event.target.files?.[0] || null;
    setSuccess("");
    if (file && (!file.size || !file.type.startsWith("image/"))) {
      setError("Choose a valid image file.");
      event.target.value = "";
    } else {
      setError("");
    }
    const nextImages = [...images];
    nextImages[index] = event.target.value === "" ? null : file;
    setImages(nextImages);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    pending.current = true;
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      await createHeroBanner({ title: values.get("title"), description: values.get("description"), images: images.filter(Boolean) });
      form.reset();
      setImages([]);
      setSuccess("Hero banner created successfully. It will appear alongside the existing service slides on the homepage.");
      await refreshHeroCarouselSlides();
    } catch (error) {
      setError(error.name === "TimeoutError" ? "The request timed out. Check the homepage before trying again to avoid creating a duplicate banner." : error.message || "Unable to create hero banner. Please try again.");
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  const inputClass = "mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600";
  return (
    <section aria-labelledby="create-hero-banner-title" className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
      <h2 id="create-hero-banner-title" className="text-xl font-semibold">Create Hero Carousel</h2>
      <p className="mt-2 text-sm text-slate-600">Add a title, description and one to three images. Each image appears as a slide with the same text, alongside the existing hero sections.</p>
      <form onSubmit={handleSubmit} className="mt-6 space-y-5" aria-busy={submitting}>
        <fieldset disabled={submitting} className="space-y-5 disabled:opacity-60">
          <div>
            <label htmlFor="hero-banner-title" className="text-sm font-medium">Title</label>
            <input id="hero-banner-title" name="title" required className={inputClass} placeholder="Enter banner title" />
          </div>
          <div>
            <label htmlFor="hero-banner-description" className="text-sm font-medium">Description</label>
            <textarea id="hero-banner-description" name="description" required rows={5} className={inputClass} placeholder="Describe your announcement or offer" />
          </div>
          <div>
            <p className="text-sm font-medium">Images (1–3)</p>
            <p id="hero-images-help" className="mt-2 text-xs text-slate-500">Choose each image separately. Image 1 is required; images 2 and 3 are optional. {images.filter(Boolean).length} selected.</p>
            <div className="mt-3 space-y-3">
              {[0, 1, 2].map(index => <div key={index}>
                <label htmlFor={`hero-banner-image-${index + 1}`} className="text-sm font-medium">Image {index + 1}{index > 0 ? " (optional)" : " (required)"}</label>
                <input id={`hero-banner-image-${index + 1}`} name={`image-${index + 1}`} type="file" accept="image/*" required={index === 0} onChange={event => selectImage(event, index)} aria-describedby="hero-images-help" className={`${inputClass} file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1`} />
              </div>)}
            </div>
          </div>
          {previews.some(Boolean) && <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {previews.map((url, index) => url && <figure key={url} className="overflow-hidden rounded-lg border border-slate-200">
              <img src={url} alt={`Selected banner image ${index + 1}`} className="h-36 w-full object-cover" />
              <figcaption className="truncate p-2 text-xs text-slate-600">{images[index]?.name}</figcaption>
            </figure>)}
          </div>}
          <button type="submit" className="min-h-11 rounded-lg bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2 disabled:cursor-wait">
            {submitting ? "Creating hero carousel…" : "Create Hero Carousel"}
          </button>
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {success && <p role="status" className="text-sm text-emerald-700">{success}</p>}
      </form>
    </section>
  );
}
