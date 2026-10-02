import { test } from "node:test";
import assert from "node:assert/strict";
import type { LandingConfig } from "@core-reservas/types";
import { getPortalImages } from "./portal-images";

function landingWith(urls: string[]): Pick<LandingConfig, "gallery"> {
  return { gallery: urls.map((url, i) => ({ url, alt: `Foto ${i + 1}` })) };
}

test("getPortalImages: nothing set gives no images", () => {
  assert.deepEqual(getPortalImages({ coverImageUrl: null, landing: null }), []);
});

test("getPortalImages: cover first, then the published gallery, capped at 3", () => {
  const images = getPortalImages({
    coverImageUrl: "https://img.example/cover.jpg",
    landing: landingWith(["https://img.example/1.jpg", "https://img.example/2.jpg", "https://img.example/3.jpg"]),
  });
  assert.deepEqual(images, ["https://img.example/cover.jpg", "https://img.example/1.jpg", "https://img.example/2.jpg"]);
});

test("getPortalImages: the gallery alone when there is no cover, without duplicates", () => {
  const images = getPortalImages({
    coverImageUrl: "https://img.example/1.jpg",
    landing: landingWith(["https://img.example/1.jpg", "https://img.example/2.jpg"]),
  });
  assert.deepEqual(images, ["https://img.example/1.jpg", "https://img.example/2.jpg"]);
  assert.deepEqual(getPortalImages({ coverImageUrl: null, landing: landingWith(["https://img.example/9.jpg"]) }), [
    "https://img.example/9.jpg",
  ]);
});
