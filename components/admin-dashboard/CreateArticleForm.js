"use client";

import { useRef, useState } from "react";
import { createDjangoArticle } from "@/services/articleService";

export default function CreateArticleForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const requestPending = useRef(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (requestPending.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    requestPending.current = true;
    setIsSubmitting(true);
    setError("");
    setSuccess("");
    try {
      await createDjangoArticle({ title: values.get("title"), content: values.get("content"), image: values.get("image") });
      form.reset();
      setSuccess("Article created successfully.");
    } catch (error) {
      setError(error.name === "TimeoutError" ? "The request timed out. Check whether the article was created before trying again." : error.message || "Unable to create article. Please try again.");
    } finally {
      requestPending.current = false;
      setIsSubmitting(false);
    }
  }

  const inputClass = "mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm transition-colors focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600";

  return (
    <section aria-labelledby="create-article-title" className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
      <h2 id="create-article-title" className="text-xl font-semibold">Create Article</h2>
      <p className="mt-2 text-sm text-slate-600">Write an article and upload an image to publish it.</p>
      <form onSubmit={handleSubmit} className="mt-6 space-y-5" aria-busy={isSubmitting}>
        <fieldset disabled={isSubmitting} className="space-y-5 disabled:opacity-60">
          <div>
            <label htmlFor="article-title" className="text-sm font-medium">Title</label>
            <input id="article-title" name="title" required className={inputClass} placeholder="Enter article title" />
          </div>
          <div>
            <label htmlFor="article-content" className="text-sm font-medium">Content</label>
            <textarea id="article-content" name="content" required rows={9} className={inputClass} placeholder="Write your article content" />
          </div>
          <div>
            <label htmlFor="article-image" className="text-sm font-medium">Image</label>
            <input id="article-image" name="image" type="file" accept="image/*" required className={`${inputClass} file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-slate-700`} />
          </div>
          <button type="submit" className="min-h-11 rounded-lg bg-green-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2 disabled:cursor-wait">
            {isSubmitting ? "Creating article…" : "Create Article"}
          </button>
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {success && <p role="status" className="text-sm text-emerald-700">{success}</p>}
      </form>
    </section>
  );
}
