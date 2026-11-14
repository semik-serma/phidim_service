"use client";

import { fetchHeroBanners, heroBannersToSlides } from "../services/heroBannerService.js";

// Visitors load shared API data rather than depending on an admin's browser storage.
let slides = [];
const listeners = new Set();

export function getHeroCarouselSlides() {
  return slides;
}

export async function refreshHeroCarouselSlides() {
  try {
    slides = heroBannersToSlides(await fetchHeroBanners());
    listeners.forEach(listener => listener(slides));
  } catch {
    // Preserve loaded campaigns and built-in service slides during an outage.
  }
  return slides;
}

export function subscribeHeroCarouselSlides(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
